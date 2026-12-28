# The feel panel

Owner, 2026-10-20: "dev-only sliders for the new numbers. The owner tweaks them on a phone and tells us the values, and
we commit them." This is that panel. The owner tunes feel numbers on their own phone on the live site, and no other
player is affected.

## What it guarantees

- **Everyone plays the defaults.** `feel(id, DEFAULT)` returns the shipped constant. It returns an override only when
  all three of these hold:
  1. this device's `localStorage` holds an override (key `fel.feel.overrides.v1`; it is never sent anywhere);
  2. the server opened the panel for this user. `GET /api/feel-panel` answers `{ enabled: true }` only when
     `FEEL_PANEL_ENABLED` is on **and** the user's id is on `FEEL_PANEL_USERS`, or the user is an admin
     (`lib/admin/requireAdmin.ts`, `role === 'admin'`). `FEEL_PANEL_USERS` is a narrow permission: it opens the feel
     panel and nothing else. The `admin` role also opens the CRM and the admin dashboards (owner decision,
     2026-10-20). No email or id is written in code; the list lives only in the server env;
  3. the run may carry overrides (`lib/feel-panel/sessionGate.ts`).
- **Overrides apply only in a playtest run.** The run must be a `/play/<mode>?playtest=1` run. The server already
  records that run as unpaid with no `GameSession` row (`lib/sessions/runEligibility.ts`, `PLAYTEST`). It pays no XP,
  shards, Lab Credits, coins, PRQ, streak, season XP or mastery, and it adds nothing to a leaderboard or to the
  Arena's rival draw.
- **Some sessions are always blocked.** Overrides are ignored when any of these URL keys is present, even with an
  empty value, and on `/play/party`:

  | Key | Session |
  |---|---|
  | `arena` | a staked Arena duel |
  | `mp` | an async friend challenge |
  | `c` | a friend's challenge link |
  | `signature` | the weekly Signature ladder, the repo's ranked surface |
  | `story` | a Story node, which pays a reward |
  | `carnival` | the Court Carnival relay |
  | `net` | online play against another person |
  | `party` | a party-room start |
  | `ranked` | reserved for a future ranked session |
  | `agent` | a probe or agent run, which measures the defaults |

  A test fails if GameShell starts reading a new query key that this table does not cover
  (`lib/feel-panel/sessionGate.test.ts`).
- **No challenge links from an override run.** GameShell will not mint a challenge link from a page where overrides
  were applied. The mint route accepts any score the client sends.
- **Values stay in safe bounds.** Every knob has a safe `min`/`max`. Values are clamped and stepped on load and on
  every set, so a hand-edited `localStorage` value cannot go outside the bounds.
- **Reads are cheap.** `feel()` is a null check, or one `Map.get`. It allocates nothing and never reads storage per
  frame. Storage is read once, when the server opens the panel.

## Turning it on (the owner)

1. Find your user id. Sign in on the live site, open `/api/auth/session`, and copy the `"id"` value from `"user"`.
   This only reads; nothing is written.
2. Set two server env vars in the production server environment, then deploy. Deploying is the owner's step.
   - **`FEEL_PANEL_ENABLED=1`**. `1`, `true`, `on` and `yes` turn it on; anything else, or unset, leaves it off.
   - **`FEEL_PANEL_USERS=<your user id>`**. This is a comma list of exact user ids, matched case-sensitively, so
     add more people with `id1,id2`.

   Both are read per request (`lib/flags.ts` `isFeelPanelEnabled()`, `isFeelPanelUser()`). No role change, no schema
   change and no database write are needed. An account with role `admin` also opens the panel without being listed.
3. On your phone, sign in and open a mode as a playtest run, for example
   `/play/threevthree?playtest=1` or `/play/onevone?playtest=1`. A slim **FEEL** tab sits on the left edge, at
   mid-height.
4. Tap it. For each knob the sheet shows its name, id, default and current value, a slider, and **Reset**. At the
   bottom are **Reset all** and **Copy values**. When a value differs from its default, the amber
   **FEEL OVERRIDES ON · n** chip shows at the top, with the sheet open or closed.
5. Play, adjust and play again. Values take effect on the next frame.
6. **Copy values** puts the changed knobs on the clipboard as JSON, for example `{ "hoops.aiHandRangeM": 2.8 }`.
   Paste that to us and we commit it.

On a normal (paying) run the sheet still opens, but it says "Saved on this device, NOT applied here" and offers
**Restart as a playtest run**. To turn the panel off, unset `FEEL_PANEL_ENABLED` or remove your id from
`FEEL_PANEL_USERS`. Your saved values stay on your phone and do nothing.

## Registering a knob (other lanes)

1. **Keep the constant.** It stays in its module, and it is still the default everyone plays:
   ```ts
   export const COMBO_WINDOW_SEC = 0.18;
   ```
2. **Read it through `feel()`** at the point of use, per frame or per call. Do not read it at module load: that read
   would happen once, before the panel exists.
   ```ts
   import { feel } from '@/lib/feel-panel/feel';   // inside lib/babylon: '../../feel-panel/feel'
   if (t > feel('hoops.comboWindowSec', COMBO_WINDOW_SEC)) { … }
   ```
   A default parameter also works: `fn(x, w = feel('hoops.comboWindowSec', COMBO_WINDOW_SEC))`. Use the id as a
   string literal, because the catalogue test finds reads by searching for `feel('…'`.
3. **Add a row** to the end of your group in `lib/feel-panel/knobs.ts` (`FEEL_KNOBS`). Append only, so a merge only
   ever adds lines.
   ```ts
   {
     id: 'hoops.comboWindowSec', label: 'Combo window', def: 0.18, min: 0.05, max: 0.4, step: 0.01, unit: 's',
     group: 'Hoops · moves', source: 'lib/babylon/core/HandleCombo.ts COMBO_WINDOW_SEC',
     hint: 'How late in a move the next press still chains.',
   },
   ```
4. **Pin the default.** Add one line to the first test in `lib/feel-panel/knobs.test.ts`:
   `expect(def('hoops.comboWindowSec')).toBe(COMBO_WINDOW_SEC);`.

`knobs.test.ts` checks every row automatically. Each id must have the form `<area>.<camelName>` and be unique. The
default must lie inside `[min, max]` and on the step grid. `source` must name a real file that exports that constant.
Every registered knob must be read somewhere in `lib/`, and every `feel('…')` read must name a registered knob.

**What may be a knob:** a feel number, such as a timing, distance, window or smoothing value. A score ceiling, a
payout or a price is never a knob. **assumption:** this lane chose the bounds for the four #375 knobs. They are safe,
not tuned. Widen a bound only with a reason.

## The pieces

| File | What it does |
|---|---|
| `lib/feel-panel/feel.ts` | `feel()`, the store (three conditions, storage, set/reset, copy JSON, the challenge-link latch) |
| `lib/feel-panel/sessionGate.ts` | `feelSessionBlock(pathname, search)`, the allow-list and the blocked keys |
| `lib/feel-panel/knobs.ts` | `FEEL_KNOBS`, the catalogue |
| `lib/flags.ts` | `isFeelPanelEnabled()` (`FEEL_PANEL_ENABLED`), `isFeelPanelUser()` (`FEEL_PANEL_USERS`) |
| `app/api/feel-panel/route.ts` | the server's yes or no. It always answers 200, so players get no console noise. With the flag off it reads no session |
| `components/feel-panel/feel-panel.tsx` | the client container. It is mounted once in `app/play/layout.tsx` and renders nothing until the server says yes |
| `components/feel-panel/feel-sheet.tsx` | the sheet itself (pure view) |

Knobs registered today, with their defaults unchanged: `hoops.aiHandRangeM` 2.4 m, `hoops.aiHandDwellSec` 0.35 s,
`hoops.aiHandGapSec` 0.9 s and `hoops.handClearM` 0.01 m (PR #375's `AI_HAND_RANGE_M`, `AI_HAND_DWELL_SEC`,
`AI_HAND_GAP_SEC` and `HAND_CLEAR_M`).

lane/hoops-shot-core (group "Hoops · shooting"), defaults unchanged: `hoops.distGreenNearM` 2.0 m, `hoops.distGreenFarM`
7.5 m, `hoops.distGreenMaxNarrow` 0.22 (`ShotWindow.ts`), `hoops.shotClock1v1Sec` 12 s, `hoops.shotClock3v3Sec` 14 s
(`ShotClock.ts`), `hoops.dunkRingQuality` 0.7, `hoops.dunkShortBias` 0.7, `hoops.dunkClankMinMps` 2.4 m/s and
`hoops.dunkClankSpanMps` 1.6 m/s (`RimForAll.ts`). **assumption:** the bounds are safe, not tuned. The dunk knobs move
only where a missed dunk hits the iron and how it bounces off, never the make rate (the ring's scale keeps P(made) = pct
at every quality).

lane/hoops-moves (group "Hoops · handle"), defaults unchanged: `hoops.comboOpenK` 0.5 and `hoops.comboGraceSec` 0.15 s
(`comboFlow.ts` `COMBO_OPEN_K`, `COMBO_GRACE_SEC`: when a press flows into the running move and counts toward the on-screen
combo; flow only, no odds), and `hoops.guardRangeM` 2.0 m (`GuardHand.ts` `GUARD_RANGE_M`: a live defender inside it moves the
player's ball to the outside hand; the dwell and gap are the AI hand's `hoops.aiHandDwellSec` / `hoops.aiHandGapSec`).
**assumption:** the bounds are safe, not tuned.

lane/hoops-shot-content (group "Hoops · shooting"), defaults unchanged: `hoops.ftSetupSec` 0.9 s, `hoops.ftRoutineSec` 1.2 s,
`hoops.ftSetSec` 0.3 s and `hoops.ftResultSec` 1.1 s (`FreeThrows.ts` `FT_SETUP_SEC`, `FT_ROUTINE_SEC`, `FT_SET_SEC`,
`FT_RESULT_SEC`: the free-throw trip's beats, never its meter), `hoops.bankSetDeg` 12° and `hoops.bankGlanceMs` 1100 ms
(`hoops/shotLooks.ts` `BANK_SET_DEG`, `BANK_GLANCE_MS`: the called bank's angled set and glance; look only, the ball's route is
unchanged), and `hoops.ftDistNarrow01` 0 (`FreeThrows.ts` `FT_DIST_NARROW_01`: the share of a jumper's distance narrowing the line's
green takes; owner 2026-10-24: 0, the full open window, ±65 ms; 1 = a jumper from the stripe, ±59 ms). Not knobs: the bank follow-through clips' own
chest / glance yaw (`shotKit.ts` `BANK_CHEST_YAW_DEG` 14, `BANK_GLANCE_YAW_DEG` 22), which are baked into the clip's keys when
the clip is built, not read at use. **assumption:** the bounds are safe, not tuned.

lane/hoops-defense-fx (group "Hoops · defense"), defaults unchanged, all in `BallSideShade.ts`: `hoops.ballSideShadeOn` 1
(`BALL_SIDE_SHADE_ON`; 0 = the old anchor exactly, for an A/B on the phone), `hoops.shadeOffsetM` 0.5 m, `hoops.shadeHoldSec`
0.22 s, `hoops.shadeSlideMps` 2.4 m/s, `hoops.shadeDeadBandM` 0.08 m, `hoops.shadeRangeM` 2.4 m and `hoops.shadeReseedM` 1.0 m.
**assumption:** the bounds are safe, not tuned. The shade moves only where the on-ball defender stands; no steal or strip odds,
speed or timing window reads a knob here.

lane/h3-handler (owner 2026-10-24: the still-missing parts of PRs #312 and #314, ported). Group "Hoops · handle (rest)": the dribble at
rest — `hoops.protectDribbleOn` 1, `hoops.restBounceOn` 1, `hoops.restTempoIdle` 1.2, `hoops.restTempoProtect` 1.45, `hoops.clipLockGain` 3,
`hoops.clipLockHzMax` 2.6 Hz, `hoops.clipLockMaxMps` 0.4 m/s (`anim/RestDribble.ts`); the eyes on the defender — `hoops.eyesOnDefenderOn` 1,
`hoops.readRangeM` 3.5 m, `hoops.readSpeed01` 0.42, `hoops.readGlanceEverySec` 2.4 s, `hoops.readGlanceSec` 0.55 s (`core/HoopsLook.ts`); the
guard — `hoops.protectGuardOn` 1, `hoops.guardBackM` 0.22 m, `hoops.guardOutM` 0.06 m, `hoops.guardDropM` 0.06 m, `hoops.guardSec` 0.15 s,
`hoops.guardBarXM` / `YM` / `ZM` 0.15 / 1.06 / 0.34 m (`anim/RestDribble.ts`); the protect posture — `hoops.protectPostureOn` 1,
`hoops.protectTurnDeg` 50°, `hoops.protectEyes` 0.9, `hoops.protectChestAim` 0.8 (`core/HoopsLook.ts`), `hoops.protectSinkM` 0.06 m,
`hoops.protectSinkSec` 0.18 s (`anim/ProtectSink.ts`); the move ease — `hoops.moveEaseOn` 1, `hoops.moveEaseSec` 0.2 s,
`hoops.moveEaseRateDeg` 1000°/s, `hoops.moveArmRateDeg` 1800°/s (`anim/MoveEase.ts`). Group "Hoops · jump shot": `hoops.jumperHopOn` 1
(TUNED: the jump's air time 0.88–1.02 s → ~0.5 s; 0 = the old float), `hoops.jumperApexAfterReleaseSec` 0.03 s, `hoops.jumperMinLoadSec`
0.08 s, `hoops.jumperHangOn` 1, `hoops.jumperHangScale` 0.1 (`core/JumperHop.ts`). Every `…On` knob at 0 gives back the old behaviour
exactly (each module's test pins it). None of them moves a timing window, the release frame, a speed or an odds number. **assumption:**
the bounds are safe, not tuned.

lane/h3-aware (PR #313 / #315 ported onto release, owner 2026-10-24). Group "Hoops · 3v3 awareness": `hoops.offBallLookOn` 1
(`OffBallLook.ts` `OFF_BALL_LOOK_ON`; 0 = the release feed), `hoops.manGlanceEverySec` 1.6 s, `hoops.manGlanceSec` 0.4 s;
`hoops.possessionSwapOn` 1 (`PossessionSwap.ts`; 0 = every body keeps its own brain on their ball), `hoops.foeSpaceAngleK` 0.3 (×π),
`hoops.hasBallM` 1.0 m (TUNED: release 1.8; 1.8 = release); `hoops.defenseStanceOn` 1 (`DefenseStance.ts`; 0 = no raise, the table's
lean), `hoops.defenseRaiseM` 0.15 m, `hoops.raiseReach` 0.97, `hoops.stanceEaseSec` 0.18 s, `hoops.defendLeanDeg` −6° (TUNED: the table's
10 / 8 in 3v3; the table itself is unchanged) and `hoops.defendSpine1Deg` 2° (TUNED: 8). Group "Hoops · teammate" (`threevthreeMate.ts`):
`hoops.mateReadOn` 1 (0 = release's 1 %-a-frame roll), `hoops.mateSettleSec` 0.35 s, `hoops.mateReadSec` 0.9 s, `hoops.mateHoldMaxSec`
1.8 s, `hoops.mateShootRangeM` 7.3 m, `hoops.mateDriveFromM` 8.5 m, `hoops.mateFinishM` 2.4 m, `hoops.mateDriveMaxSec` 1.6 s and
`hoops.mateLaneM` 0.9 m. **assumption:** the bounds are safe, not tuned. No make rate reads a knob here: the teammate's shot is
`teammateShoots` on the ring (RimDecides), unchanged.
lane/hoops-def-tell (#273 and #274 rebuilt, owner 2026-10-23). Group "Hoops · defense", the tell and the separation shipped ON:
`hoops.aiReachTellOn` 1 (`ReachTell.ts` `AI_REACH_TELL_ON`; 0 = the release's reach exactly), `hoops.aiReachTellSec` 0.25 s,
`hoops.aiReachStunSec` 0.35 s, `hoops.aiReachGate` 0.5 (TUNED 0.7 by hoops-p02, below), `hoops.aiStealChance` 0.22, `hoops.aiStealOnBump` 0.6 (3v3's odds, unchanged,
now 1v1's too), `hoops.pokeReadOn` 1 (0 = the old per-frame poke at the deny point exactly), `hoops.stealRatePerSec` 1.2 /s,
`hoops.pokeRangeM` 1.2 m, `hoops.pokeLeadSec` 0.1 s; `hoops.bodySepOn` 1 (`BodySeparation.ts` `BODY_SEP_ON`; 0 = the release's contact
exactly), `hoops.capsuleRadius1v1M` 0.55 m (read when 1v1 loads its bodies: restart the run after changing it), `hoops.bodyHardGapM`
0.90 m, `hoops.sepPushMps` 2.4 m/s, `hoops.sepDeadbandM` 0.01 m, `hoops.sepPopMaxM` 0.10 m. Group "Hoops · blocks" (`HoopsBlocks.ts`,
BLK-1): the six windows' centres and half-widths (`hoops.blk<Type>TMs` / `hoops.blk<Type>HalfMs`), `hoops.blkHoldMs` 220,
`hoops.blkCatchMeterFullMs` 320, the swat ranges 1.5 / 1.2 m, the catch's 35° / 1.1 m, the spike's 30°, the pin's 0.9 m and the four foul
odds 25 / 50 / 15 / 35 % with their angle (60°) and late margin (100 ms). **These block knobs move nothing in a game yet**: the selector
is not wired into the modes until BLK-2, which waits on T-B. **assumption:** the bounds are safe, not tuned.
lane/hoops-reverse (group "Hoops · movement"), all in `lib/babylon/core/HoopsStick.ts`, read per frame by `CourtMovement` on the
hoops gears (the 1v1 / 3v3 player's DribbleController and the dunk approach; `hoops.handlerTurnDeg` is the DribbleController's
alone). The owner's decision of 2026-10-23: port PR #311's H3a ("the ball handler answers the stick: quicker starts, firmer stops,
a real reversal") as knobs whose **defaults are the release values**, so nobody's game changes until the owner dials them in.

**The reversal fix ships ON** (`hoops.reverseDeg` 135): a bug fix, not a feel change. Release steered the run with
`Lerp(dir, wantDir).normalize()`; for a stick thrown straight back that lerp shrinks along the same line and normalises back to the
old direction, so after the plant the handler ran the OLD way again. A stick 135° or more round from the run now brakes through zero
and pushes off the new way. **assumption:** its brake (`hoops.reverseDecel`) defaults to today's plant bleed, 47.6 m/s².

The H3a preset (#311's tuned values; `H3A_STICK_PRESET` in `HoopsStick.ts`):

| Knob | Release (default) | H3a | What it is |
|---|---|---|---|
| `hoops.jogTau` | 0.17 s | 0.10 s | the lag to jog speed |
| `hoops.sprintTau` | 0.15 s | 0.10 s | the lag to sprint speed |
| `hoops.jogAccel` | 15 m/s² | 22 m/s² | the accel cap toward a jog |
| `hoops.sprintAccel` | 24 m/s² | 26 m/s² | the accel cap toward a sprint |
| `hoops.loadScale` | 0.45 | 0.7 | the loaded first step (1 = no load) |
| `hoops.gearDownDecel` | 9 m/s² | 12 m/s² | easing down off the turbo |
| `hoops.stopDecelLow` | 22 m/s² | 32 m/s² | the stop's brake at a walk |
| `hoops.stopDecelHigh` | 11 m/s² | 26 m/s² | the stop's brake at top speed |
| `hoops.plantDecel` | 47.6 m/s² | 34 m/s² | the plant's bleed on a cut over ~110° at pace |
| `hoops.handlerTurnDeg` | 540 °/s | 720 °/s | the handler's turn rate |
| `hoops.turnTrueArc` (new) | 0 | 1 | 1 = a turn is a real rotation (slerp); 0 = the lerp, which turns a 90° stick at ~64 % of the rate |
| `hoops.kickSec` (new) | 0 s | 0.1 s | the turbo press's 0.9 m/s kick spread over this (0 = one frame) |
| `hoops.cutSec` (new) | 0 s | 0.08 s | the cut cost paid over this (0 = one frame) |
| `hoops.jerk` (new) | 0 (off) | 900 m/s³ | the most the acceleration changes per second |
| `hoops.reverseDeg` (new) | 135° | 135° | THE FIX: a stick this far round is a reversal |
| `hoops.reverseDecel` (new) | 47.6 m/s² | 34 m/s² | the reversal's brake through zero |
| `hoops.retreatSpeedK` (TUNED, new) | 0.7 | 0.7 | the retreat (the stick held more than 120° from the facing the retreat dribble keeps) tops out at this share of a jog; forward runs, sprints and slides never read it; 1 = no cap |

**The retreat cap** (owner decision 2026-10-24: "a real backpedal is slower than running forward"): with the fix a held straight pull-back
retreats, and before the cap it backpedalled at a full jog, or at a full sprint with the turbo held. `hoops.retreatSpeedK` 0.7 caps it at
0.7 × jog (3.05 m/s), with the turbo held too. It is not part of #311 and is the same in the H3a preset.

`hoops.turnTrueArc` is the one knob #311 did not have as a number: its slerp came on with `reverseDeg`. It is split out so the fix can
ship on while the turn stays exactly as it is. A committed hop (the step-back's `ignoreStickFor`) always glides on the release stop
(22 / 11), whatever the stop knobs say, as #311 kept it: its travel is the move's separation.

Paste this into the panel's values (the format **Copy values** produces) to play H3a:

```json
{ "hoops.jogTau": 0.1, "hoops.sprintTau": 0.1, "hoops.jogAccel": 22, "hoops.sprintAccel": 26, "hoops.loadScale": 0.7,
  "hoops.gearDownDecel": 12, "hoops.stopDecelLow": 32, "hoops.stopDecelHigh": 26, "hoops.plantDecel": 34,
  "hoops.handlerTurnDeg": 720, "hoops.turnTrueArc": 1, "hoops.kickSec": 0.1, "hoops.cutSec": 0.08, "hoops.jerk": 900,
  "hoops.reverseDecel": 34 }
```

Measured (`scripts/probes/_stick-response.mts`, the real DribbleController at 60 fps; `PRESET=h3a` applies the preset through
`feel()`), release → H3a: jog to 90 % 450 → 267 ms; sprint to 90 % 400 → 300 ms; stop from a jog 233 ms / 0.53 m → 150 ms / 0.32 m;
from a sprint 400 ms / 1.41 m → 233 ms / 0.73 m; the velocity flips on a straight pull-back never (before the fix) → 217 ms (the fix
at defaults) → 250 ms (H3a), and the retreat then runs at 3.05 m/s (the cap); a 90° cut settled 250 → 167 ms; the largest one-frame speed jump 1.13 → 0.57 m/s. These are #311's own
numbers, reproduced exactly (the retreat cap aside: it came after #311). **assumption:** the bounds are safe, not tuned.

lane/hoops-p01-controls (1v1 / 3v3 ten-phase pass, phase 1 "controls that answer"; group "Hoops · movement"). The 1v1 / 3v3
ball handler (every DribbleController body) now runs on its own gears, `GEARS_HANDLER` (`core/CourtMovement.ts`); `GEARS_HOOPS` stays
release, so the dunk approach (DunkMode) is unchanged unless a knob is dialled. Five rows' **defaults changed** to H3a's own numbers (the
owner's #311 set), only where a phase-1 gate needed them, and three rows are **new**:

| Knob | Release | Now (default) | Why (the gate) |
|---|---|---|---|
| `hoops.jogTau` (TUNED) | 0.17 s | 0.10 s (H3a) | 90 % of the jog's pace ≤ 0.25 s (release 0.45 s) |
| `hoops.jogAccel` (TUNED) | 15 m/s² | 22 m/s² (H3a) | same |
| `hoops.loadScale` (TUNED) | 0.45 | 0.7 (H3a) | same, and the onset |
| `hoops.stopDecelLow` (TUNED) | 22 m/s² | 32 m/s² (H3a) | stop from a jog ≤ 0.25 s / ≤ 0.6 m |
| `hoops.stopDecelHigh` (TUNED) | 11 m/s² | 26 m/s² (H3a) | stop from a sprint ≤ 0.35 s / ≤ 1.0 m (release slid 0.42 s / 1.40 m) |
| `hoops.firstStepMps` (TUNED, new) | 0 | 0.3 m/s | the root moves 2 cm ≤ 2 frames after the press (release 4, H3a 3): the press is answered on its own frame |
| `hoops.reversePlantHold` (TUNED, new) | 1 | 0 | a reversal at pace ≤ 0.22 s to half the pace the new way: release's plant held 2.7 m/s the OLD way for 0.1 s first |
| `hoops.reverseLaunchSec` (TUNED, new) | 0 | 0.2 s | same: the push-off out of a reversal is a launch (no loaded step), as a move's explode is |

The step-back's committed hop still glides on the release stop (22 / 11) by name, whatever these say. The H3a preset now also carries the
three new knobs at their release values, so it still plays #311 exactly. **Everything is one paste from release**
(`RELEASE_STICK_PRESET` in `HoopsStick.ts`):

```json
{ "hoops.jogTau": 0.17, "hoops.jogAccel": 15, "hoops.loadScale": 0.45, "hoops.stopDecelLow": 22, "hoops.stopDecelHigh": 11,
  "hoops.firstStepMps": 0, "hoops.reversePlantHold": 1, "hoops.reverseLaunchSec": 0 }
```

Measured (the real DribbleController at 60 fps), release → now: onset 4 → 2 frames; jog to 90 % 450 → 250 ms; stop from a jog 250 ms /
0.53 m → 150 ms / 0.29 m; from a sprint 417 ms / 1.40 m → 233 ms / 0.69 m; a jog reversal to half pace the new way 450 → 183 ms. The
browser rig (`scripts/probes/hoops-gap`, the real modes, seed 7, PRO) agrees: onset 4 → 2 frames (1v1) and 3 → 2 (3v3); stop from a jog
250 ms / 0.53 m → 150 ms / 0.29 m and from a sprint 417 ms / 1.40 m → 233 ms / 0.68–0.69 m in both modes. A snap reversal of the left
stick at pace is a left-stick MOVE in the game (a behind-the-back / crossover cut), not this reversal: 283 ms to half pace, unchanged. **assumption:** the gates' bands are the hoops-audit's proposal, not owner numbers; the
three new values are the least that meet them, not felt yet.

lane/hoops-overtime (group "Hoops · rules"), **new**: `hoops.overtime3v3Sec` 30 s (`threevthreeOvertime.ts` `OVERTIME_3V3_SEC`, PR #268's
number): a 3v3 tied at the horn plays sudden-death overtime on this clock, and level again when it runs out is another overtime.
It moves only how long an overtime lasts, never who wins it or what a bucket is worth. **assumption:** the bounds (10–90 s) are
safe, not tuned.
lane/tiebreak-cam (group "Tennis · camera"), new number, default as shipped by that lane: `tennis.portraitHeroMargin` 0.15
(`netPortraitCam.ts` `PORTRAIT_HERO_MARGIN`: on a phone held upright, Tennis and its tiebreak variant turn the play camera
only when the player would come closer than this share of the frame's width to a side edge; wide screens are never touched).
**assumption:** the bounds (0.05 to 0.35) are safe, not tuned.
lane/dunk-flagship (group "Dunk · lobs"), new numbers, default as shipped by that lane: `dunk.oopLobFlightSec` 1.0 s
(`DunkFlagship.ts` `OOP_LOB_FLIGHT_SEC`: the ALLEY-OOP passer lobs the ball while the dunker is still running, this long
before the catch beat; it was a 0.35 s pass thrown after the take-off). It moves only when the pass leaves and how high it
arcs; the catch, the slam window and the card are unchanged. **assumption:** the bounds (0.5 to 1.6 s) are safe, not tuned.
lane/dunk-flagship Phase 3 (group "Dunk · lobs"), new number: `dunk.oopLateCatchClipT` 0.8 (`DunkFlagship.ts`
`OOP_LATE_CATCH_CLIP_T`): when the dunker leaves the floor before the passer's run-throw is due (A early, RT let go early), the
passer lobs on the take-off frame to this beat of the flight clip (the off-glass lob's hang beat). Before, it was a 0.35 s
bullet thrown at 0.9 × the rise. Later gives a higher drop into the hand and less time before the slam window (1.05).
**assumption:** the bounds (0.6 to 1.0) are safe, not tuned.
lane/dunk-flagship Phase 5 (group "Dunk · body"), new, OFF by default: `dunk.realJumpPersonal` 0 (`DunkFlagship.ts`
`REAL_JUMP_PERSONAL`): on, the body path's full take-off is the athlete's own VERIFIED best countermovement jump (a saved Quick
Screen, read through GET /api/dunk/verified-jump: verified 18+ and opted in, checked at read time; lib/jump/seam.ts's verified
rule) instead of the fixed 0.70 m; clamped to 0.25–0.95 m. No verified jump: the fixed mapping. Like every knob, never in
ranked, staked or paid play.
lane/dunk-flagship (group "Dunk · run-up"), new, default unchanged: `dunk.runwayStrideScale` 1 (`DunkFlagship.ts`
`RUNWAY_STRIDE_SCALE`): the run-up's leg pace reference (3.6 ÷ 1.1 m/s, as shipped) × this. Re-paced to 3.95 m/s on the rig,
the run-up skated less at a sprint and more at 2.5–5 m/s, no overall gain, so the shipped pace stays and this is the owner's
dial. **assumption:** the bounds (0.8 to 1.4) are safe, not tuned.
lane/dunk-flagship (group "Dunk · slam"), TUNED, flagged: `dunk.slamHitStopBigMs` 100 ms and `dunk.slamShakeBig` 0.18
(`DunkFlagship.ts` `SLAM_HITSTOP_BIG_MS`, `SLAM_SHAKE_BIG`): a perfect slam's hit-stop and shake. Every make froze 70 ms and
shook 0.12 before; an ordinary make (accuracy ≤ 0.5) still does, and cleaner ones grow toward these (`slamImpact`).
**assumption:** the bounds (70–160 ms, 0.12–0.30) are safe, not tuned.

lane/dunk-flagship Phase 7 (group "Dunk · finishes"), new, OFF by default: `dunk.slamVariants` 0 (`DunkSlamVariant.ts`
`SLAM_VARIANTS_ON`): on, the LEFT STICK held at the A press inside the slam window calls the finish — back (away from the rim)
a REVERSE (`dunk_finish_reverse`; the body turns its back to the iron at 15.7 rad/s and meets it once 0.8 of the half-turn is
done), up a TWO-HAND POWER (`dunk_finish_two_hand`), each named on the card (+0.6 / +0.3 difficulty, new numbers). Read only on
the live press inside the window; a called air trick keeps its own flush; the d-pad tricks are untouched (DunkSlamVariant.test).
Like every knob, never in ranked, staked or paid play.

lane/dunk-flagship P11 (group "Dunk · finishes"), new, OFF by default: `dunk.finishOverRing` 0 (`DunkOverRing.ts`
`FINISH_OVER_RING`; owner call 1 of 2026-11-10: the shipped finish stays, this is the A/B to feel first). 0 = the shipped finish,
line for line: the ball meets the front of the rim and the flush carries it in. 1 = the hand carries the ball over the ring —
up in front of the rim, in over the lip, down through the middle — and lets it go inside the ring. Every dunk in the mode ends
this way while it is on (the plain flush, the REVERSE, the TWO-HAND POWER, a called trick's flush). The numbers behind it are all
new and read only with the knob on (`OVER_RING` in `DunkOverRing.ts`); the measured table is in `docs/DUNK-FLAGSHIP.md` §17.
A ball the hand could not carry over in time is let go at the front of the rim as shipped: the knob never turns a make into a
miss. Like every knob, never in ranked, staked or paid play (DunkUnlocks.verifiedJump.test proves it on this knob).

lane/hoops-round2 (owner 2026-10-20, HOOPS DEFENSE / CONTACT; every number new, the owner has felt none of them yet):

- Group "Hoops · AI reaction" (`hoops/reaction.ts`), **TUNED (new behaviour)**: `hoops.aiReactRookieMs` 420 ms, `hoops.aiReactProMs`
  220 ms, `hoops.aiReactEliteMs` 120 ms (`AI_REACT_ROOKIE_MS` / `_PRO_MS` / `_ELITE_MS`, the owner's numbers and Difficulty's
  `reactionMs`). Every hoops defender brain (1v1's rival, 3v3's three) sees the ball and the attackers this late, carried forward on
  the motion it saw then: a straight run is tracked with no lag, a change of direction is seen this late. Before: 0 ms on every tier.
  No speed, reach or odds changes. Staked and head-to-head runs play PRO, at the default.
- Group "Hoops · team defense" (`hoops/teamDefense.ts`, 3v3 only): `hoops.doubleTeamOn` 1 (0 = one man on the ball, the release),
  `hoops.doublePaintM` 3.0 m, `hoops.doubleAfterSec` 0.45 s, `hoops.doubleMaxSec` 2.0 s, `hoops.doubleCooldownSec` 4.0 s (a ball held
  inside 3 m of the rim for 0.45 s draws the nearest other defender; he goes back on the pass, when the ball leaves the paint, or after
  2 s; then none for 4 s); `hoops.switchOnScreenOn` 1 (0 = fight through every screen, the release), `hoops.switchHelpM` 2.6 m,
  `hoops.switchCooldownSec` 1.5 s (a pick on the ball defender: the screener's man takes the ball when he is within 2.6 m of the
  handler and nearer than the screened man; a swap, nobody unmarked).
- Group "Hoops · contact" (`hoops/handCheck.ts`, `hoops/contactPoses.ts`, 1v1 and 3v3): `hoops.handCheckOn` 1 (0 = nothing counted,
  nothing drawn), `hoops.handCheckReachOverM` 0.15 m (the forearm is on the hip inside BODY_STANDOFF 1.10 m + this; the standoff is
  unchanged), `hoops.handCheckGapSec` 0.3 s, `hoops.handCheckFoulCount` 4, `hoops.handCheckWindowSec` 5 s (4 arrivals inside 5 s is the
  Ref's HAND-CHECK; staying on the hip is one), `hoops.contactPoseOn` 1, `hoops.contactEaseInSec` 0.12 s, `hoops.contactEaseOutSec`
  0.2 s, `hoops.contactChestLeanDeg` 7° (the drawn poses: the defender's forearm toward the hip, the handler's free arm as a bar, the
  defender's chest in; drawn only, every rotation put back after the frame).

**assumption:** the bounds are safe, not tuned. A ranked, staked or head-to-head run reads every default above (`feel()` is closed there).

lane/dunk-flagship Phase 2 (group "Dunk · landing"), new, default unchanged: `dunk.landLeadSec` 0 s (`DunkFlagship.ts`
`LAND_LEAD_SEC`): how long before touchdown the landing absorb fades in. A 0.10 s lead measured worse on the rig (the hips arrive
faster into the same short crouch: landing hip pops 2 → 4), so it ships off; the owner's dial. **assumption:** the bounds (0 to
0.25 s) are safe, not tuned.

lane/hoops-p02-defense (1v1 / 3v3 ten-phase pass, phase 2 "defence is skill, not dice"; owner 2026-10-20 HOOPS DEFENSE; the owner has
felt none of these yet — every default is flagged in the lane report):

- Group "Hoops · blocks (hand meets ball)" (`hoops/blocks.ts`), **TUNED (new behaviour)**: `hoops.blockDiceOn` 0 (1 = today's block rolls
  back exactly: `aiBlockChance`, `checkBlock`'s window, `jumpSwats`, goaltending with no touch); `hoops.blkShoulderM` 1.55 m and
  `hoops.blkArmM` 0.85 m (the reach: a sphere of the arm around the shoulder, the shoulder riding the contest jump — 2.40 m standing);
  `hoops.blkContactM` 0.14 m (the ball's centre this close to the reach is a touch); `hoops.blkLookSec` 0.25 s (how much of a release's
  flight is read); `hoops.aiBlockLeadSec` **TUNED 0.15 → 0.25 s** (the AI leaves the floor this long before the release it expects, so the
  top of his jump meets the ball); `hoops.aiBlockReactOn` 0 (1 = his jump also waits out his tier's reaction after my gather: measured,
  a PRO jump then never reached a quick finish); `hoops.blkReleaseJumperM` 2.6 m (TUNED 2.45 → 2.6 after calls 1A / 2A) and `hoops.blkReleaseLayupM`
  2.5 m (the block reads the ball from where it leaves the hand, above the court: the release fires before the clip's arms are up,
  the rig read their layups leaving from 1.65–1.74 m, and from the chest any jump reached them); `hoops.blkDeflectMps` 2.4 m/s and `hoops.blkDeflectUpMps` 1.4 m/s (the ball off the hand, along
  the line it was hit).
- Group "Hoops · contest" (`hoops/contest.ts`), **TUNED (new behaviour)**: `hoops.oneContestOn` 1 (0 = each shooter's old formula);
  `hoops.contestRangeM` 2.6 m (the distance term's zero; was 2.2 on my jumper, 3.0 on theirs and my mates'); `hoops.contestDistW` 1;
  `hoops.contestJump` 0.32 and `hoops.contestJumpFloor` 0.35 (a contest jump on its curve: 0.32 at the top, 0.11 leaving or landing,
  0 once landed — was a flat 0.3 for 0.7 s); `hoops.contestCloseout` 0.1 and `hoops.contestCloseoutFullMps` 3 m/s (a closeout running AT
  the shooter adds up to 0.1; past him, nothing).
- Group "Hoops · defense" (`hoops/steals.ts`, `hoops/pressure.ts`), **TUNED (new behaviour)**: `hoops.stealDiceOn` 0 (1 = today's strip
  rolls: 0.22 a reach, 0.6 on the bump, 0.18 a bump strip); `hoops.stripReachM` 1.2 m (TUNED 0.95 → 1.2: the poke's own reach), `hoops.stripShieldM` 0.25 m,
  `hoops.stripBallMaxY` 0.85 m (the strip lands when his hand can get to the ball: in reach, not behind the handler's body, off the
  palm); `hoops.onBallCushionM` 1.35 m and `hoops.onBallCushionPerMps` 0.3 s (the on-ball man's most room on a moving handler: 1.35 m + 0.3 s ×
  his speed — about today's room against a 6 m/s sprint, pressure on a probing dribble; 0 = today's contain lever, uncapped).

**assumption:** the bounds are safe, not tuned; the defaults are this lane's calibration on the rig and the headless sim (lane report),
not owner numbers. A ranked, staked or head-to-head run reads every default above.

lane/hoops-p02-defense, coordinator calls 1A / 2A (2026-10-28), **TUNED**: `hoops.aiReachGate` 0.5 → 0.7 (a steal intent in range becomes
a reach more often; the strip is still his hand on the ball) and, new as a knob, `hoops.aiBlockJumpChance` 0.3 → 0.45 (`HoopsDefense.ts`
`AI_BLOCK_JUMP_CHANCE`: in range at my gather the AI leaves the floor this often, else a hand up; the block is his hand on the ball).

lane/hoops-p03-rivals (1v1 / 3v3 ten-phase pass, phase 3 "rivals that play basketball"; owner playtest 2026-10-27; the owner has felt none of
these yet — every default is flagged in the lane report). Group "Hoops · rival offense", all **new**:

- The 1v1 rival's MOVE KIT (`hoops/rivalOffense.ts`): `hoops.rivalKitOn` 1 (0 = the release's script exactly: check, weave, sidestep,
  step-back, three shots); the reads — `hoops.rivalTightM` 1.25 m (tight invites the spin, the hesitation and the post-up; off him, the
  crossover and the in-and-out), `hoops.rivalClosingMps` 1.6 m/s (closing this fast is a bite: the hesitation), `hoops.rivalSagM` 2.6 m and
  `hoops.rivalPullUpRangeM` 6.2 m (in his lane but this far off, inside this range: PRO and ELITE pull up), `hoops.rivalAdaptK` 1 (× the
  tier's adapt rate: how hard he leans on what worked against you); the moves — `hoops.rivalHesiSec` 0.3 s, `hoops.rivalHesiGoMps` 5.8 m/s,
  `hoops.rivalSpinSec` 0.6 s; the post-up — `hoops.rivalPostMinM` / `hoops.rivalPostMaxM` 2.6 / 10 m (the rim distances he posts from: a back-down from the check is in it — the rig's scripted defender holds him at the top, 9.4–9.9 m),
  `hoops.rivalPostMps` 1.4 m/s (the back-down), `hoops.rivalPostMaxSec` 1.6 s (then the turnaround), `hoops.rivalPostHookM` 2.3 m (inside it,
  a hook); the floater's corridor `hoops.rivalFloaterMinM` / `hoops.rivalFloaterMaxM` 2.0 / 5.0 m. No make chance reads a knob here: a
  floater and a fade are `rivalShotPct` 'jumper' from where they leave the hand, a hook a 'layup'.
- The 3v3 rival TEAM OFFENCE (`hoops/teamOffense3v3.ts`): `hoops.teamOffenseOn` 1 (0 = the release's one lerped drive exactly);
  `hoops.rivalTakeBackM` 6.9 m (a fresh possession is taken back beyond the arc first; 0 = from where he is), `hoops.rivalHandlerMps`
  3.4 m/s (his pace off the drive), `hoops.rivalProbeSec` 1.6 s (the probe at the top, × the tier), `hoops.rivalScreenWaitSec` 2.4 s,
  `hoops.rivalBudgetSec` 10 s (past it he attacks now, × the tier), `hoops.rivalAttackPullUpSec` 0.8 s (held in front on the attack, the
  pull-up), `hoops.rivalPullUpMaxM` 6.0 m (the off-the-dribble pull-up only inside it: the release's jumper base has no range term). The
  attack's pace is the release's `DRIVE_MPS` 5.4 m/s and the tell its `GATHER_TELL_SEC` 0.35 s; every finish (`rivalReleasePct`, the
  block, the contest) is the release's.

**assumption:** the bounds are safe, not tuned; the defaults are this lane's calibration on the headless possession sim
(`scripts/probes/hoops-gap/rival-sim.mts`) and the rig, not owner numbers. A ranked, staked or head-to-head run reads every default above.

lane/hoops-p04 (1v1 / 3v3 ten-phase pass, phase 4 "feet and transitions"; owner 2026-10-20: "blend + minimum-hold rules on every clip
change"). The owner has felt none of these yet; every default is flagged in the lane report.

- Group "Hoops · transitions" (`anim/hoopsTransitions.ts`), **TUNED (new behaviour)**: `hoops.transitionRuleOn` 1 (0 = every state's
  own fade and the old dwell exactly); the fade floors — `hoops.gaitFadeSec` 0.22 s (dribble / run loop to loop; was 0.10–0.18),
  `hoops.defenseFadeSec` 0.2 s (slide / backpedal / closeout / crossover step; was 0.12–0.20), `hoops.crossFadeSec` 0.2 s (offence ↔
  defence, a loop after a beat), `hoops.beatFadeFloorSec` 0.1 s (a mode's beat: a move, a reach, a shot — the clip still starts on the
  press's frame; was as low as 0.05), `hoops.priorityFadeSec` 0.08 s (a stagger, the floor, a dunk); `hoops.minHoldSec` 0.22 s (a loop
  plays this long before a sibling loop replaces it — the release's dwell, now for every loop group).
- Same group (`hoops/releaseTiming.ts`): `hoops.releaseToClipOn` 1 (the rival's jumper / finish clip is paced so the ball leaves on its
  release key — the 3v3 tell, the 1v1 gather; 0 = the clip from its first frame, as before) and `hoops.jumperFromRiseOn` 1 (the hero's
  jumper is entered at its rise, its load dip skipped, and paced from there to the green; 0 = from the first frame). Neither moves a
  release in time or a make chance: only the clip moves.
- Same group (`anim/basketballTree.ts`, **TUNED (new behaviour)**): `hoops.plantReleaseFadeSec` 0.12 s — the plant-and-cut lock (0.18 s)
  lets its foot back to the clip over this instead of in one frame; 0 = the old one-frame release. (Correction, hoops-p04b: p04 credited
  the hero's 8–10 000 °/s thigh spike to this lock's release. The rig's stage tracer puts it on the stop accent below; this fade stays as
  a general one-frame-release fix, not as that spike's cure.)
- hoops-p04b, same group (`anim/locoAccent.ts`): `hoops.accentOffBeatsOn` 1 — the stop / start accent (the sink and lean, legSink's leg
  re-solve) is off while the tree plays a beat or a hold, as the layer's header always said; 0 = it read the loop state under a beat and
  kept sinking through the step-back gather (the thigh spike: 7 396 and 10 254 °/s, 1v1 seed 7 frames 343 / 349, traced to this layer).
- hoops-p04b, same group (`hoops/contactPoses.ts`, **TUNED (new)**): `hoops.contactArmSwapSec` 0.15 s — which arm the contact poses drive
  (the defender's hand-check arm, the handler's arm bar) eases per arm over this when it changes, and a handle move lets the bar go over it
  (the hand-check keeps the last ball side through the move); 0 = the one-frame swap (3v3 seed 7: one arm 0 → 79°, the other 58 → 0° in
  a frame, 3 500–6 000 °/s). A body's first contact still takes its arm at once (the hand-check's own k eases in).
- hoops-p04b, same group (`anim/ballCarry.ts`, **TUNED (new)**): `hoops.carryArmSpeedSec` 0.12 s — the dribble's arm weights (the ball
  arm's pace reach, the off arm's swing in at 0.35–0.65 of speed) follow the body's speed eased over this; a gear change stepped them in
  a frame. 0 = the frame's speed, as before. The ball's push-ahead and the guard keep their own easing.
- hoops-p05, same group (`anim/ballCarry.ts`): `hoops.carryLetGoToClipOn` 1 — when a shot, a pass or a pick-up takes the ball out of the
  dribble, the ball arm (and the off arm) eases ALL the way back to the clip's pose over the let-go's own fade (0.14 s, unchanged). 0 = the
  let-go as it was: the reach's target faded but the solved arm still sat about 44° off the clip on the fade's last frame and cut there in
  one frame (the step-back gather, 1v1 seed 7: about 3 967 °/s, the hero's last severe pop in phase 4b). No new time, so no new number.
- hoops-p05b, same group (`anim/ballCarry.ts`): `hoops.carryStartHandOn` 1 — a dribble starts from where the palm had the ball, and that
  offset fades out over the first bounce (START_FADE_PHASE, unchanged). Only the ball took it: the hand went straight to the stroke's own
  point, so the palm sat the offset off the ball through the whole first bounce (1v1 seed 7, the gear stop into the sprint: the first top
  drawn 12.8 cm off; the hand tracer has the carry's own pass take the palm from on the ball to 13.5 cm off it). The hand now takes the
  same faded offset — starting from where the hand held the ball (the held ball sits in the palm, not under the stroke's hand point),
  so the wrist does not jump round the ball on the first frame — and the reach that takes the arm over from the hold keeps the elbow's
  swing limit (720 °/s, unchanged) from its
  first frame (without that, aiming the hand at the real ball swung the upper arm 8 696 °/s on the rig's first dribble frame). 0 = as it
  was. No new number.
- hoops-p05, the hero's slide (owner 2026-11-10: "fix it"), same group. Each is NEW BEHAVIOUR, on by default, with 0 = today's exactly:
  - `hoops.backpedalReverseOn` 1 (`anim/basketballTree.ts`) — the captured backpedal (CMU 78_24) is a forward run on the hero rig, so a
    retreat was a moonwalk (the feet ran forward on the spot while the body backed off). 1 plays it in reverse: the feet plant and the body
    backs off over them. The stride reference is unchanged (3.31 m/s). 0 = forward, as before. Every body with the capture (hero, rival,
    3v3) gets it: it is the clip's direction, not a hero rule.
  - `hoops.defenseLegsOn` 1 (`anim/basketballTree.ts`, `anim/moveLegs.ts`) — the steal reach, the block reach and the held hand-up are
    whole-body clips whose feet stand still. While one plays on a body moving on the floor, the legs keep the defensive loop they were in
    (stride-matched, by speed: none under 1.0 m/s, all from 2.4 — the legs layer's own numbers), follow a change of direction after the
    usual 0.22 s hold with the defence loops' own 0.2 s blend, and stand down in a block jump's flight. 0 = the clip's standing legs.
  - `hoops.hipSteerOn` 1 (`anim/hipSteer.ts`, the hero in 1v1 and 3v3, on defence only) — the pelvis and legs turn toward where the body
    is going while the chest stays on the man, so a diagonal slide or retreat steps along its travel. **NEW NUMBERS (flagged):**
    `hoops.hipSteerMaxDeg` 50° (the most the pelvis turns off the chest), `hoops.hipSteerSec` 0.14 s (the ease), `hoops.hipSteerFromMps`
    0.8 m/s and `hoops.hipSteerFullMps` 1.8 m/s (no turn under the first, all of it from the second). 0 = square hips, as before.
- hoops-p05b, same group: `hoops.closeoutStepOn` 1 (`anim/basketballTree.ts`; the clip `bball_closeout_step`, authored in
  `anim/authored/basketball.ts`) — the closeout fires only at 2.9 m/s and up, but the old closeout swung its legs in place (about 0.9 m/s at
  its rate cap), so every closeout skated. The new clip is the same picture (chest up, hips low, one hand high) on chop steps paced to the
  closeout's stride reference, 3.6 m/s at rate 1 (2.0–6.7 m/s across the stride matcher's range). Bench, the man 2 m ahead, 3–6 m/s:
  slide p90 9–12 → 0.1–1.0 cm a frame. 0 = the old closeout clip exactly. No new feel number (the clip's own keys are pinned by a test).
- hoops-p05b, same group: `hoops.loopInStepOn` 1 (`anim/basketballTree.ts` RIGHT_STRIKE_PHASE) — the stepping closeout started on its
  first frame (the right foot landing) wherever the run it cut was in its stride, so through the crossfade the two clips had the legs in
  opposite stances (3v3 seed 7: the two leg pops the switches added, 741–809 °/s). A run into it now starts it at the same point of the
  stride. The table's numbers are where each clip's right foot lands (bball_mc_run 0.88, measured with the slide bench), not feel
  numbers. 0 = as it was.
- hoops-p05, phase 5 (the ball lives in the hand), same group: `hoops.passFromHandOn` 1 (`hoops/ballHandoff.ts`) — a 3v3 teammate's
  pass (the swing, the ball back to me, the lob) starts its flight where the ball is in his hands; it started at his root + 1.2 m, so the
  ball jumped out of the hand on the release. The aim point and the pass speed are unchanged. 0 = the old start.
- hoops-p05b, phase 5, same group: `hoops.passHomeOn` 1 (`hoops/ballHandoff.ts`, `core/BallHandling.ts` PassFlight.homeTo) — a 3v3 chest
  or bounce pass in flight eases its landing point from where it was aimed (the receiver led at the ball's speed) onto where the receiver
  really is, at the same chest height (smoothstep in the flight's progress: nothing at the throw, all of it at the catch). The flight time
  is the throw's, so catch timing is unchanged. It landed on its aim wherever he was: 3v3 seed 7, the hero's pass to mate1 caught with his
  palms 1.14 / 1.48 m off the ball and drawn into the hand in one frame (1.67 m). The lob keeps its own aim. 0 = as it was.

**assumption:** the bounds are safe, not tuned. A ranked, staked or head-to-head run reads every default above.

lane/gameplay-clean-3 (owner: "Gameplay needs to be really clean"; the runtime pops clip-smooth could not reach). The owner has not felt it
yet.

- Group "Anim · transitions" (`anim/FootPlanting.ts`), **TUNED (new behaviour)**: `anim.plantEngageSec` 0.1 s. The foot planter on every
  body now eases its two-bone leg solve in when it starts holding a foot and out when it stops, instead of stepping in one frame. The
  solve throws the knee toward the root's forward, so on a stance whose knees open elsewhere (Derby's batter) the first solved frame
  was a 25° thigh jump with the foot still. 0 = the old one-frame engage and release exactly. The pin, its weight curve and its release
  fade (`RELEASE_FADE_SEC` 0.1 s) are unchanged.

- Same group (`anim/PostureLayer.ts`), **TUNED (new behaviour)**: `anim.hipYawFold` 1. A posture window that keeps only part of the
  clip hip turn (Football Rush `spin`, keep 0.5) read the clip yaw WRAPPED, which jumps from +180 to -180 degrees: the hips flipped
  180 degrees in one frame at the half-turn. The read is folded past 90 degrees (unchanged up to 90, back to 0 at 180), so the strip
  is continuous. 0 = the old wrapped read exactly.

- Same group (`anim/FootPlanting.ts`, lane/gameplay-clean-4), **TUNED (new behaviour)**: `anim.plantReleaseSec` 0.1 s, the release
  fade's own time. A pin the clip lets go of (a lift, a take-off, a landing) now eases back onto the clip in ROTATION: the hip and knee
  the layer wrote last are held and slerped onto the clip's. The old release faded the target and solved it each frame, which rebuilt
  the leg in one frame when the root or the clip jumped on that frame (Football Rush's hurdle and TD spike: thighs 41 to 70 degrees a
  frame). 0 = the old target fade exactly.

- Same group (`anim/FootPlanting.ts`, lane/gameplay-clean-5), **NEW (on / off, no tuned number)**: `anim.plantReplantEase` 1. A foot
  that plants again while its leg is still easing off the last plant keeps easing (the release carries on under the new plant). The
  clean-4 release ended on the spot at a replant and the leg snapped the rest of the way in one frame: a body sliding in a stance let
  each foot go at the drift limit and took it straight back, so a thigh jumped about 33 degrees at every replant (measured headless,
  `FootPlanting.replant.test.ts`; 6 degrees with the clean-4 release off). 0 = a replant ends the release at once, exactly as before.
  Feel-check: Showdown or Karate, walk and strafe in guard; watch the knees.

- Same group (`anim/CharacterAnimator.ts`, lane/gameplay-clean-5), **NEW (on / off, no tuned number)**: `anim.fadeHoldEnded` 1. A
  one-shot move (a strike, a hit react) that reaches its last frame while it is still blending out is held on that frame until the
  blend ends. Before, it stopped mid-blend, the weight it still had was gone in one frame, and the body jumped toward a stale pose:
  Showdown's hit react into guard moved the arms 21 to 30 degrees and the thighs 22 to 25 in one frame, every time (the rig); on the
  hero headless 33 degrees, now 16, no worse than the blend around it (`CharacterAnimator.fadeHold.test.ts`). 0 = the old behaviour
  exactly. No blend time changed. This is the shared animator: every mode's moves blend out through it, the hoops modes included.
  Feel-check: Showdown, take a hit and watch the body come back to guard.

- Same group (`anim/FootPlanting.ts` + one call in `modes/AeroAcesMode.ts`, lane/gameplay-clean-5), **NEW (on / off, no tuned
  number)**: `anim.plantSeatedOff` 1. A body its mode seats in a vehicle holds no foot plant. Every spawned hero carries the foot
  planter, and the Aero Aces pilot sits with his ankles at the root's height, so the planter pinned his feet to the ground while the
  plane flew on and let them go a frame later: knees 51 to 63 degrees and thighs 22 to 40 in one frame, 2 to 3 hard pops a run (the
  rig; none with the planter off). Aero now marks its pilot seated. 0 = the mark is ignored, exactly the old layer. Feel-check: Aero
  Aces, watch the pilot's knees through a loop.

- Same group (`anim/footUndo.ts`, lane/foot-base, 2026-12-26), **NEW (on / off, no tuned number)**: `anim.footUndo` 1. A leg layer's
  turn of the foot lasts one frame. footGlide, the crossover dip and the protect sink turn each ankle back so the foot stays flat, from
  whatever is on the bone; no hoops clip measured moves the feet itself, so that was their own last turn and the turns piled up: in 1v1
  and 3v3 the soles ended up facing the camera (ankles up to 180 degrees over; on the bench 6 of 6 clips, now 0 of 6). 0 = the old
  behaviour. A body with only the posture layer on its feet (karate, the sprints, dance) is unchanged. Feel-check: 1v1, stand and dribble
  for ten seconds, watch the shoes. Since lane/hand-base the same switch covers the hands: the crouch layers turned them the same way.

**assumption:** the bounds (0 to 0.4 s) are safe, not tuned. A ranked, staked or head-to-head run reads the defaults.

## Owner calls, 2026-11-10 (delegated: "handle those 5 open calls"; lane/owner-calls-1110)

The owner has not felt this yet.

- Group "Anim · transitions" (`anim/footballTree.ts`), **TUNED (flagged)**: `football.hurdleFadeSec` 0.12 s (was the stiff-arm slot's
  0.06 s, which the hurdle shared). How long the carry blends into the hurdle's jump. Measured headless on the hero over 24 carry
  phases, at 1× and 1.4× carry rate (`footballTree.hurdleFade.test.ts`): the worst one-frame thigh turn is 24–25° at 0.06 s (the rig
  read 26° in play), 15–17° at 0.12 s, 13–15° at 0.15 s; the knee 12–13° → 7.5–8.7°. The carry's own stride is about 6° a frame.
  0.06 = the old blend exactly. The juke, the spin and the stiff arm keep 0.06 s. Feel-check: football, hurdle a downed man at a
  sprint; do the legs tuck with the hop, or lag it?

## Baseball bat, 2026-11-10 (lane/bat-grip-2)

The owner has not felt this yet.

- Group "Baseball · bat" (`modes/baseballBat.ts`), **NEW numbers (flagged)**: `baseball.batGripLostM` 0.4 m and
  `baseball.batGripBackM` 0.3 m. The bat (Derby and the three-innings batter) is drawn only while both fists can be on it: it hides
  once the fists are more than 0.4 m apart and comes back when they close to 0.3 m. Before, the bat was strung between the two
  hands whatever the arms were doing, so the innings batter coming back to the stance (after a strikeout, a run, a celebration)
  held it across hands 0.5 to 0.8 m apart for the first tenth of a second. Measured on the clips (`baseballBatHeld.test.ts`,
  `scripts/probes/bat-grip-2/blend-headless.ts`): a held stance reads 0.07 m, the swing's follow-through 0.23 m, the swing back to
  the stance 0.35 m at its widest (the bat stays drawn through it), a free hand 0.40 m and more. `batGripLostM` at its 2 m maximum
  never hides the bat: the old behaviour exactly. Draw-only: no score, grade or timing reads the bat. Feel-check: baseball, strike
  out or get a hit and watch the batter come back to the plate; does the bat appear in the hands cleanly, or pop in late?
  **assumption:** the bounds (0.25 to 2 m, 0.1 to 0.4 m) are safe, not tuned.
## gameplay-clean-5, 2026-11-10 (the hurdle's way out; the owner has not felt this yet)

- Group "Anim · transitions" (`anim/footballTree.ts`), **TUNED (new, flagged)**: `football.hurdleExitFadeSec` 0.2 s (the hurdle used
  the carry's own 0.1 s on the way out). How long the hurdle's jump blends back into the carry. The jump's clip runs out a few frames
  before the landing and the arms came down from the jump's reach to the tuck in six frames: the rig read LeftArm 31, RightArm 23 and
  RightForeArm 15 degrees a frame at every hurdle, football's last repeating hard pop. Measured headless on the hero over 6 carry
  phases at 1× and 1.4× (`footballTree.hurdleExit.test.ts`): the off arm 30.9° a frame at 0.1 s, 19.6° at 0.16, 15.7° at 0.2, 12.6°
  at 0.25. 0.1 = the old blend exactly. Every other way into the carry (the snap, a juke, a spin, the stiff arm) keeps 0.1 s.
  Feel-check: football, hurdle at a sprint; do the arms come down with the landing, or hang in the air after it?

lane/dunk-switch-on (owner 2026-11-10, "turn all 4 on"): `dunk.finishOverRing` and `dunk.slamVariants` default **1** (both off in
staked, ranked and challenge runs whatever the default; 0 restores the old finish / slam exactly); new `dunk.slamPower` 1 (the
TWO-HAND POWER on its own); `dunk.runwayStrideScale` **TUNED 1 → 1.1** (1 = the old pace); new `dunk.landAbsorbDeep` 1 (the deep
landing; 0 = the old `dunk_land_absorb` alone). Measurements in docs/DUNK-FLAGSHIP.md §18.

## gameplay-clean-6, 2026-11-10 (owner: "address what you found"; the owner has not felt these yet)

- Group "Anim · transitions" (`anim/ballCarry.ts`), **NEW (on / off, no tuned number)**: `anim.carryPushedBounce` 1. The dunk run-up's
  dribble uses the pushed bounce the hoops modes already use: the ball is fastest at the floor and the hand meets it slowing at the
  top. The old bounce was fastest at the hand and turned round there in one frame, and the ball arm turned with it: 35 to 60 degrees
  in one frame at every bounce (the rig's dunk run-up: 14 hard pops in 14 s). Headless on the hero: 56.8 → 26.2 degrees. Only the dunk
  runway uses this carry. 0 = the old bounce exactly. Feel-check: dunk, run up with the ball; watch the dribbling arm.
- `anim.inertial` (AF-1's inertial clip transitions, existing knob, still **0**): when on it now reaches every spawned body (it was
  the heroes of the modes that opted in), and three of its holes are fixed with no knob of their own (they only run while a body is
  inertial): a switch made from a clip's end callback (the late switch: a hit react or knockdown running out into the idle threw the
  arms 55 to 57 degrees in one frame), clips that key only some bones (a leg the guard does not key: 35.7 degrees), and a node no
  clip shown so far had keyed (guard to the high kick: the knee 68.4 degrees; now held by `anim.inertialAllBones`).
- The switch-on lane's inertial work, taken over by this lane (coordinator 2026-11-10; `docs/SWITCH-ON.md` section 6 on
  lane/switch-on), merged on top of the three fixes above. All read only while a body is inertial; each off value restores AF-1:
  - `anim.inertialAllBones` 1 (new): every bone any of the body's clips keys keeps its pose history; a bone the new clip does not key
    eases onto its bind pose. 0 = AF-1.
  - `anim.inertialMatchVel` 1 (new): the offset is a 3-D rotation vector starting at the old motion's speed minus the new clip's. 0 = AF-1.
  - `anim.inertialMinHalfLifeSec` **0.045 s** (new number): the shortest half-life an offset decays with (AF-1's 0.5 x the fade is
    0.02 to 0.03 s on the fighters' switches). 0 = AF-1.
  - `anim.inertialModesOn` **1** (new switch, ON): the inertial blend on by default on the hero in karate, karate VS, showdown, mixed
    combat, duel and skateboard, the modes measured better; 0 = those modes linear exactly as before. Every other mode stays linear
    unless `anim.inertial` is 1. Measurements and the per-mode decision: GAMEPLAY-CLEAN-AUDIT section 4h. Feel-check: karate, throw
    jabs out of a run; showdown, take a hit; skateboard, push and ollie.

## gameplay-clean-7, 2026-11-11 (owner: "address what you found above"; the owner has not felt these yet)

All in group "Anim · transitions", all **NEW (on / off, no tuned number)**; each 0 restores the old behaviour exactly. Measurements:
GAMEPLAY-CLEAN-AUDIT section 4i.
- `anim.inertialEndedHold` 1: with inertial transitions, after a hit react or a knockdown has FINISHED and the idle takes over, the legs
  the idle does not move stay where they are, as with the plain crossfade. Before, they swung back to the rest pose: the hero's thighs
  up to 25 degrees a frame for about 10 frames (headless: 25.1 to 4.9 degrees; the plain crossfade 5.0). A move cut before its end
  still eases those bones the old way (it matches the plain crossfade there). Feel-check: karate or showdown, get hit and stand still.
- `anim.inertialHipsPos` 1: with inertial transitions, the hip height eases into the new move like the rotations do. The blend looked
  for the hips by a name the bodies a mode spawns do not have (`Hips_c240`), so on every in-game body the hips jumped to the new move's
  height in one frame (headless, crouch to idle: 25 cm in a frame to 3 cm; in play, the six inertial modes' largest hip step a frame
  22-43 cm to 4-13 cm). The trade: skateboard's first push bends the right leg about 36 degrees for one frame (all three runs). Feel-check:
  karate, a knockdown and the get-up; skateboard, the first push.
- `anim.inertialFootballOn` 1 and `anim.inertialSurfOn` 1 (new switches, ON): the inertial blend by default on the football runner and
  on the surfer (the rig measured fewer hard pops on each, two runs a side). 0 = the plain crossfade there, exactly as before.
  Feel-check: football, juke and hurdle; surf, air and land.
- `anim.inertialTwinLinear` 1: when a basketball body switches the ball to the other hand, that one switch uses the plain crossfade
  even with inertial transitions on (inertial, both upper arms flipped about 128 degrees in one frame after every hand change in
  3v3). Only matters where a basketball body is inertial, which none is by default.
- `anim.celebrateEase` 1: the arms-up celebration after a made shot or a dunk (`dunk_mc_celebrate_big`) turns the upper arms at most
  about 20 degrees a frame; its capture swung them 28 to 32 degrees a frame as the elbows came out (headless: 29.5 / 31.5 to 15.9 /
  16.2 degrees). The clip is re-keyed when it is built; the file is not edited. Feel-check: 1v1, make a shot.

## hoops-p06, 2026-11-12 (1v1 / 3v3 phase 6 "flow and pace"; the owner has not felt these yet)

Group "Hoops · flow and pace". Each is NEW; 0 restores the old behaviour exactly (tests pin both). Measurements: HOOPS-GOAL-GAP §3i.
- `hoops.boardBounceOn` 1 (`hoops/rebound.ts`): the board RACE the modes fall back on (a swat at the rim, a block at the release, a
  rattled-out dunk, and a live board nobody came down with in 4 s) has no die any more. It goes to the body nearest the spot where the
  ball next comes down to `hoops.boardTakeYM` (2.4 m), less the seal (the mode's own 1.6 m) and `hoops.boardJumpEdgeM` (0.5 m) for a
  jump that is still up. A dead heat goes to the defence. 0 = distance plus a 2.6 m random term, as before. Most boards were already
  physical (the live board) and do not change. Feel-check: 1v1, get a shot swatted, then box out a miss.
- `hoops.replayCapSec` 2.5 s (`court/hoopsMoments.ts`): a big-play replay (a dunk, a block, an ankle-breaker) holds the game at most this
  long on screen, cut to the window around the moment (60 % before it, 40 % after). Before it was 2.4–5 recorded seconds at half speed:
  4.8–10 s before the next possession. 0 = the old length. Feel-check: dunk on him; the replay should be short and on the moment.
- `hoops.rivalSizeUpSec` 4 s (`hoops/rivalOffense.ts`): after the check the 1v1 rival works you beyond the arc (a walk to the top, a slow
  weave, a probe move about every second — the kit's moves at a third of their push) for this long (× ROOKIE 0.75 / PRO 1 / ELITE 1.15,
  ± 25 %) before he attacks. A probe that beats you ends it at once; a reach that misses is punished as often as his tier reads
  (ROOKIE 15 %, PRO 55 %, ELITE 90 %); the 6 s shot clock counts only the attack after it. 0 = he attacks off the check, as before.
  Feel-check: 1v1 PRO on defence: does he size you up, and does reaching at the top cost you?
- `hoops.teamSizeUpSec` 1.5 s (`hoops/teamOffense3v3.ts`): the 3v3 rivals' FIRST touch of a possession (not a swing's catch) probes
  this much longer at the top (× the tier's probe share), with one more probe move. Flag: the same lever as `hoops.rivalProbeSec`, on
  the first touch only. 0 = the probe as before.
- `hoops.handChangeCatchLeadSec` 0.45 s (`anim/ballCarry.ts`; `anim/handlePaths.ts` pathAt's `catchLeadSec`): on a dribble HAND CHANGE (the
  carry's own crossing, not a stick or AI move) the hand that will catch the ball starts to come and meet it this long before the catch.
  It used to be the schedule's 0.06 s: the arm swung 100–140° in four frames at the move limit (a hard pop on both arm bones). Headless,
  the hero with the carry, 64 hand changes: hard events within half a second of a change 56 → 35; the catching palm on the catch frame
  unchanged (median 0.20 m both). 0.06 = as before. Feel-check: 1v1, dribble at a stand and switch hands with the stick.
- Phase 7 (bodies that touch) adds no knob: both its gates already read true on the release (0 overlap frames in nine rig runs; defensive
  clip changes ≤ 2.5 a second, the 1v1 hero 0.6 with the size-up on). The 3v3 pair loop now reads the one standoff (`BODY_STANDOFF / 2`,
  the same 0.55 m it typed). HOOPS-GOAL-GAP §3i.
- `hoops.guardHandRestGapSec` 1.5 s (`modes/hoopsFlow.ts`; the play audit's sinker 1, HOOPS-AAA-GAP-PLAY): standing guarded (under 0.6 m/s),
  the automatic outside hand crosses the ball at most once in 1.5 s; it crossed about once a second, and every crossing is a hand change
  (the audit: 14 of 21 hard pops in a 22 s idle 1v1 run). On the move it is the rule as before (`hoops.aiHandDwellSec` 0.35, `hoops.aiHandGapSec`
  0.9, unchanged). Its crossing also takes `hoops.handChangeCatchLeadSec` (headless, that path: 56 → 35 hard events in 64 changes, as the
  carry's own). 0 = as before. Feel-check: 1v1, stand dribbling with him shading you; the ball should not ping-pong.

### hoops-p08 — clean screen (2026-11-12)

Group "Hoops · screen". Each is NEW; its off value restores the old behaviour exactly (tests pin both: `lib/babylon/ui/hudHints.test.ts`).
The audit is `docs/HOOPS-AAA-GAP-SHOW.md` (sinkers 2 and 4); the before / after counts are in the lane's report.
- `hud.mcSubsWithVoice` 0 (`ui/micSubtitles.ts`): a line the court's MC is saying out loud (ModeMic marks `micVoiced` when the line's audio
  starts) shows no subtitle box; the player can turn subtitles on with the new CC chip beside MC (kept on the device), and a line with
  no audio (the voice off, no bank, no Web Audio) always shows its words. Screen readers are unchanged (they read `mic` from the caption
  bus). 1 = every line subtitled, as before. Feel-check: 1v1 on a phone; the MC talks and nothing covers the player.
- `hud.hintPlays` 3 (`ui/hudHints.ts`): the one-line control hint in 1v1 and 3v3 shows for the first three plays of a mode in a session
  (a play ends at a score on either side, a shot or dunk that starts, the next ball, the next dunk), then stops. "GET OUT OF THE PAINT"
  is a rule warning and always shows. On a touch screen the hint never names a pad button or a key: a button the touch deck has is
  named by the deck's own word (SQUARE (L) → SHOOT), and any part that still names a pad or a key is dropped. 0 = always, as before.
- `venue.halfCourtCrowdCards` 0 (`nexus/veniceBoardwalk.ts`): the boardwalk row's twelve flat cut-out figures stand behind the dunk's
  rim only (the dunk and the duel). 1v1, 3v3 and 3-Point stand on the same Venice and had them right behind their rim; they no
  longer load the file. 1 = on every Venice court, as before.

### hoops-p08 — phone budget (2026-11-12)

Group "Hoops · phone budget". Each is NEW; its "as before" value restores the old build exactly. What they cut was found with the lane's
census probe (`scripts/probes/hoops-p08/scene-census.mts`: the phone's worst frame, mesh by mesh); `scripts/hoops-phone-budget-tests.ts`
holds the result in CI. Phone tier only unless said.
- `perf.phoneInkTrim` 1 (`scene/phoneCasters.ts`): the ink contour (AnimeInk: two extra draws a part) skips the eyes, the shoe soles, the
  socks and the accessories — each inside a bigger part's outline. The body, hair, top, shorts and shoes keep their line. 0 = every part.
- `perf.phoneSockCast` 0 (`scene/phoneCasters.ts`): the sock stays out of the 512² shadow map (its shadow is inside the leg's). 1 = it casts.
- `perf.phoneFarPropTex` 512 (`scene/phoneTextureCap.ts`): in 1v1, 3v3 and 3-Point the parked bus and sedan (30–60 m off) and the ball
  (24 cm) upload their maps at 512² (37 MB → 9 MB). The dunk parks the bus on its corner as a wall-run prop and keeps 1024². 1024 = as before.
- `perf.propMergeOn` 1 (`visual/VenueProps.ts`, every tier): a prop model's parts that share a material are one thin-instanced mesh (the
  far pier: fifteen parts in two materials → two; the Venice dunk set: 35 masters → 22). Same geometry, same placements. 0 = one per part.
- `venue.veniceLookV2` 1 (`lib/adventure/venice/courtsDressing.ts`, the Venice hub; improvement pass phase 5, NEW): chain-link fences (open
  on the walk-up side), benches (the run's long bench), light poles, a name board per court on one atlas, and PBR grounds and sea. 0 = V1's
  look (its floating name signs).
- `venue.veniceLife` 1 (`lib/adventure/venice/hubLife.ts`, the Venice hub; improvement pass phase 6, NEW): gulls wheeling over the sea (one
  thin-instanced billboard draw; a phone flies 3, desktop 6) and, on desktop and up only, people standing at Court 2's sideline and by the
  other courts (the shipped crowd bodies). A phone gets no crowd-tier people (cut-out cards); `venue.venicePhoneWatchers` stands six real ones. 0 = V1's empty park.
- `venue.venicePhoneWatchers` 1 (`lib/adventure/venice/hubLife.ts`, the Venice hub; V2, NEW, owner 2026-11-18): a phone stands six real
  people at the courts (four at the run, two by Court 1) — the crowd's baked bodies, never its cut-out cards. 0 = gulls only.
- `venue.veniceCourtLife` 1 (`lib/adventure/venice/courtLife.ts`, the Venice hub; V2, NEW): a shooter working round Court 4's arc (the
  shipped jump shot, follow-through and catch; the ball arcs to the rim, in or off the iron), and on desktop a rebounder there, a pair on
  Court 1 and a jogger on the bike path (no riding clip fits). A phone gets none: one shooter measured 57-77 draws against the phone row's 56, even without its outline and shadow. 0 = empty courts.
- `venue.veniceCamCollide` 0 (`lib/adventure/venice/courtsDressing.ts`, the Venice hub; V2, NEW): one invisible proxy mesh of the park's
  solids (fences, poles, posts, hoops, palms, the boardwalk row) and name boards, flagged for the shared CameraDirector's own occlusion
  probe. No camera number changes. 1 leaves the see-through chain-link fences out (measured with them in: the pull-in at a fence jumped
  3-5 m in a frame and swung off the player); 2 puts them in; 0 = the camera passes through everything, as before. SHIPS AT 0
  (reverted, 2026-11-18): at the boardwalk row level 1 cut the camera 3.9 m in one frame to straight overhead (the director's
  boxed-in fallback). Easing the shared director's pull-in is the owner's call; the levels stay for that test.
- `venue.veniceSound` 1 (`lib/adventure/venice/hubSound.ts`, the Venice hub; improvement pass phase 7, NEW): the ocean bed, dribbles and
  shots from unseen pickup games down the beach, the run cheering now and then near Court 2, and footsteps (concrete vs sand), all through
  SoundKit (mute and volume apply; the recorded hoops bank once loaded). 0 = V1 (the harness's mood crowd bed).
- `venue.veniceSolids` 1 (`lib/adventure/venice/hubSolids.ts`, the Venice hub; improvement pass phase 8, NEW): the hoop posts, the boardwalk
  row's front, the palms in the park and (with `venue.veniceLookV2`) the fences, benches, light poles and board posts are block pieces: walls
  to the movement sim's own step rule. No movement number changes. 0 = V1 (walk through them).
- `venue.walkupV2` 1 (`lib/adventure/venice/hubSolids.ts`, the Venice hub; improvement pass phase 8, NEW): a court's card comes up on the
  court or in its gold ring after 0.25 s, and holds until a metre past. 0 = V1 (a 28 m box round the court, behind the fence too, at once).
- `venue.veniceWayfinding` 1 (`lib/adventure/venice/hubUi.ts`, shown by `app/play/venice/wayfinding.tsx`, the Venice hub; improvement pass phase 9, NEW): the first-visit hint (once per
  device), the north-up mini-map of the four courts with you on it, and the card's keys (Enter or X plays, Y plays with your party). 0 = V1.
- `venue.coastDoor` 1 (`lib/adventure/venice/coastDoor.ts`, drawn by `coastDoorView.ts`, the card in `app/play/venice/stage.tsx`; lane/coast-door, NEW): the boat to the Coast and Islands. A jetty and a boat on the sand west of the courts (a stand-in for the pier end until the Pier district is walkable); step into its gold ring and the card's "Take the boat to the coast" opens `/play/coast?from=venice&spot=pier.end`; the coast's way back (`?spot=pier.end`) lands you beside the ring, facing the boat. 0 = no boat, no card, and `?spot=pier.end` lands at the court gate as before. One draw (the landing, merged), the ring an instance of the courts' own.
- `venue.storyDoor` 1 (`lib/adventure/venice/storyDoor.ts`, drawn by `storyDoorView.ts`, the card in `app/play/venice/stage.tsx`; lane/story, NEW): the story gate. A stone gate on the sand east of the courts, mirroring the boat; step into its gold ring and the card's "Play the story" opens `/play/adventure?from=venice`; the story's "Back to Venice" opens `/play/venice?spot=story.gate` and lands you beside the ring, facing the gate. 0 = no gate, no card, and `?spot=story.gate` lands at the court gate. One draw (the gate, merged), the ring an instance of the courts' own.
- `story.endCard` 1 (`lib/babylon/adventure/story/progress.ts`, shown by `app/play/adventure/stage.tsx`; lane/story, NEW): when a chapter ends, its end card (the chapter's recap, the XP its beats paid, the level, the spell and the gates it opened, then the next chapter or "to be continued"), with Keep exploring and the way out. Its words are data (`[DRAFT]` until the owner writes them). 0 = the chapter ends straight into the hub's free roam, as before.
- `story.foeFallBack` 1 (`lib/babylon/adventure/world/story/runtime.ts`; lane/story, NEW, a fix): a live encounter's monster or boss that falls below its world's kill height is put back where it spawned. Before, it fell for ever while still alive, so its camp could never be cleared — measured: Chapter 1 resumed at the wall run (seed 11) knocked a skitter off camp 1's edge to y −10,629 and the chapter could not go on. 0 = as before.
- `story.shutGateLine` 1 (`lib/babylon/adventure/story/progress.ts`, read by `AdventureMode`; lane/story, NEW): in free roam (no chapter beat waiting), standing in a hub gate with no chapter behind it yet, the HUD's objective line reads "This gate is still asleep". Before, walking into such a gate did nothing and said nothing (a dead end). HUD text, not a banner. 0 = as before.
- `story.showDraftTags` 0 (`lib/babylon/adventure/story/shown.ts`, read by `AdventureMode` and `app/play/adventure/stage.tsx`; lane/story, NEW, coordinator 2026-11-21: "Players must never see the literal bracket tags"): the story's data keeps its `[PLACEHOLDER]` / `[DRAFT]` marks; at 0 every story string on screen (the HUD's spell and partner, the objective line, the dialogue box, the start screen, the end card) shows its words plainly ("Fire Bolt", not "[PLACEHOLDER] Fire Bolt"), and the dialogue box's PLACEHOLDER chip and the end card's DRAFT chip are hidden. 1 = tags and chips shown, for the owner's review. Before: the chips always showed and the HUD showed the raw spell name.
- `story.startProgress` 1 (`lib/babylon/adventure/story/progress.ts`, shown by `app/play/adventure/stage.tsx`; lane/story, NEW): the start screen says which chapter and which step you are at, and its button says CONTINUE (START on a fresh story, EXPLORE THE HUB once every chapter is played). 0 = START and the first chapter's title, as before. The resume itself is unchanged (it always resumed at the saved beat).
- `venue.deferScenery` 1 (`lib/adventure/venice/courtsView.ts`, the Venice hub; venice-v1 improvement pass phase 3, NEW): the courts load in
  their plain base colour and the player first; the painted courts, the palms and the boardwalk row arrive once the player can move.
  0 = everything during the load, as V1.
- `perf.veniceSharedCourt` 1 (`lib/adventure/venice/courtsView.ts`, the Venice hub, every tier; lane/venice-v1, 2026-11-17, NEW): the four courts
  are ONE court mesh drawn as instances. 0 = a mesh, material and asphalt detail map per court (the prototype's way: about 4 MB more on a
  phone, measured 73 → 77 MB; the painted court itself was already cached per scene).
- `perf.sharedGroundOn` 1 (`nexus/veniceBoardwalk.ts`, every tier): the boardwalk's tiled grounds wear the kind's one painted tile (the
  tiling is in the UVs: the same repeat) instead of a copy each, and the two sand planes share one grain and one mottle; so the four
  aprons, the two sands, the two seas, the two surf strips, the posts and the flags are one mesh each. A plane's tint rides in its vertex
  colours (the PBR shader multiplies albedo colour, texture and vertex colour the same way), so the aprons, the walk and the plaza (one
  concrete, three tints) are ONE mesh too. (The sands share only when both planes are
  long enough for the shared repeat to be the same picture; measured on 3v3 and 3-Point, the north strip keeps its own.) 0 = a texture copy, a material and a draw per plane.
- `perf.phoneRailBodies` 2 (`nexus/veniceBoardwalk.ts`): a phone's Venice rail keeps two of its five onlookers (the two ends).
  Half-court modes only (1v1, 3v3, 3-Point); the dunk and the duel keep their rail. FLAG: this one is visible — three fewer
  people at the side of the court on a phone (the 3v3's texture memory reaches its row only with it). 5 = all five.

## hoops-perf, 2026-11-12 (owner: "join each body into one mesh", "cut heap churn"; no feel number changes)

Group "Hoops · phone budget". NEW; its off value restores the old build exactly.
- `perf.bodyMergeOn` 1 (`core/bodyMerge.ts`, mounted by `core/CharacterLibrary.ts` for every spawned body, every mode; 1 = the phone
  tier, 2 = every tier):
  once a body has held still for 12 frames, its skinned parts that the renderer treats alike (same skeleton, shadow maps, lights,
  vertex attributes, morph target names, culling, render group, side, visibility) are drawn by ONE mesh with one sub-mesh per part.
  The parts are not changed or disposed: they are only taken out of the camera pass and the render-target lists while the merged
  mesh draws for them. It swaps in only when every sub-mesh compiled to the same shader its part draws with; opaque and
  alpha-tested sub-meshes keep their part's place in the draw order, and the ink line is set per part. Any change to a part
  (a kit swap, a tint, the body mask, a creator shape, a fade) puts the parts back that frame. Draws are the same; active meshes
  drop (a court body: nine or ten parts become three or four). Phone by default: the phone's frame measured identical (0 px on every
  look and court checked); desktop's cascaded shadow showed small differences on two looks (football kit body 181 px, max step 21; a
  tall Creator frame 12 px, max 4). Kit PACK garments keep their own mesh. 0 = one mesh per part.

## hoops-p09, 2026-11-12 (1v1 / 3v3 phase 9 "one rulebook"; the play audit's sinkers 2 to 6 and 10; the owner has not felt these yet)

Group "Hoops · one rulebook". Each is NEW, and its OFF value restores the old behaviour exactly (`lib/babylon/hoops/rulebook.test.ts`
pins both). Measured with `scripts/probes/hoops-p09/rulebook-measure.mts` (before = every knob off).
- `hoops.skillShotOn` 1 (`hoops/rulebook.ts`, `core/SharedShot.ts`): **the release decides the shot.** Inside the green it goes in, outside
  it misses; how far outside says how (a rim-out just past the edge, a brick far off; early short, late long). The contest AT THE RELEASE
  and the distance only narrow the green; tiredness and a cold run narrow it a little, a hot run and called glass widen it a little. No
  draw. 0 = the grade sets a rate (perfect 0.97, good 0.80, early 0.35, late 0.30) and the ring draws, as before.
- `hoops.jumpGreenScale` **ships at 1 (today's width)** (coordinator 2026-11-12: the rule alone removes the luck without costing a decent
  player points before the owner has felt a narrower green). **The proposal for the shooting session is 0.62**: the jumper and fadeaway
  green at this share of the old width (an open jumper's green 117 → 72 ms at 4.5 m, 104 → 65 ms from three). Session: start at 1.0 and
  narrow toward 0.62 (0.8 in between: a decent thumb 25.7 points over the 20 shots). Measured: at 1.0 a decent thumb (45 ms) scores the
  same over a game's 20 shots as before (29.5 → 29.5 points) while a masher falls 18 → 6; at 0.62 the decent thumb falls to 22 and a
  sharp one (12 ms) rises 39 → 46.
- `hoops.freeFinishContest` 0.3: a layup or other finish contested less than this goes in however it was timed. 0 = every finish needs the green.
- `hoops.finishContestNarrow` 0.5: with the release deciding, a contested finish's green is narrowed by this share at a full contest (the
  layup bars are floored, so a body on you barely narrowed them; the old contest bite on the rate did that job). 0 = no extra narrowing.
- `hoops.aiSharedShotOn` 1: the 1v1 rival, the 3v3 rivals and your 3v3 teammates release on YOUR meter (their style, contest and
  distance), graded and decided by the same rule. What differs is their hand: a timing error drawn from a spread per level,
  `hoops.aiTimingRookieMs` 75 / `hoops.aiTimingProMs` 38 / `hoops.aiTimingEliteMs` 28 / `hoops.aiTimingMateMs` 38 ms (100 / 71 / 52 / 71
  until hoops-calls, 2026-12-01: see the note below this entry; ROOKIE 54 → 75 by the owner's round-2 pick, owner-calls-2 below); a rival behind and
  forcing it spreads wider, one protecting a lead a little tighter (core/Nerve). The lob and the putback stay dunk rates. 0 = their own
  tables (rivalShotPct, rivalReleasePct, matePct), as before. Measured at the shipped width (the rival sim, human-like defender): the 1v1
  rival's jumpers ROOKIE 7 → 17 %, PRO 7 → 24 %, ELITE 6 → 31 %; his layups 53 / 54 / 55 → 35 / 42 / 56 %; the 3v3 rivals' points a shot
  0.41 / 0.54 / 0.67 → 0.38 / 0.56 / 0.76. The spreads were picked against the green: the same rates as 62 / 44 / 32 give at the proposed
  0.62, so if the session narrows the green, tighten these by the same share (× the new scale) or the rivals get worse.
  **Re-tuned 2026-12-01 (hoops-calls, owner: "You can tune it").** All four hands tightened by one share (38 / 71), so the tiers keep
  their spacing: ROOKIE 100 → 54, PRO 71 → 38, ELITE 52 → 28, teammates 71 → 38 (kept equal to PRO, as before). Why: against a patient,
  tight human defender (`rival-sim.mts --def humanset`: 1 m in front, 220 ms late, never reaching) the PRO rival scored 0.54 points a
  possession; HOOPS-GAP-PLAN §2b's bar is "a fair game at PRO is near a point a possession". Measured (3 seeds × 500 possessions, the
  owner-calls switches forced on; the same shots read at both hands): tight defender ROOKIE 0.44 → 0.81, PRO 0.54–0.56 → 0.98–1.00,
  ELITE 0.70–0.72 → 1.23–1.26; the reaching human defender ROOKIE 0.28–0.31 → 0.47–0.51, PRO 0.63–0.67 → 1.01–1.07, ELITE 0.93–0.97 →
  1.39–1.44; the sagging defender PRO 0.63–0.64 → 1.09–1.10; the 3v3 rivals (human defender, 300 a tier) points a possession ROOKIE
  0.33–0.34 → 0.59–0.61, PRO 0.44–0.45 → 0.77–0.79, ELITE 0.67–0.68 → 1.08–1.10. For scale, a decent human thumb is 45 ms: the PRO rival
  now times a little better than that. To go back: 100 / 71 / 52 / 71.
- `hoops.moveReadOn` 1 (`hoops/rulebook.ts readTheMan`; HandleSystem, TripleThreat's jab, the pump fake, the pass fake, off the head): a
  move or a fake beats the man only when he is off balance (in his jump or his reach), coming at you faster than `hoops.moveCommitMps`
  1.4 m/s, or moving across you the wrong way faster than `hoops.moveLeanMps` 0.6 m/s (the modes' own "closing" and "set" lines). Against
  a set man the move keeps the ball safe and nothing more. The jab bites only the first two of a possession; the pass fake moves a man
  standing at least `hoops.passFakeLaneCos` 0.6 square in the lane; off the head comes off clean when its odds are 0.5 or better. No roll.
  0 = the odds and the roll, as before.
- `hoops.gatherCloseoutOn` 1 (`DefenderBrain.closeOnGather`): once his tier's reaction (420 / 220 / 120 ms) has passed inside your jump-shot
  meter, the man on you steps up to `hoops.gatherCloseoutM` 0.8 m. The pull-up three for a decent thumb: 1.7 → 0.6 to 0.7 points a shot at
  PRO and ELITE. Its answers: the pump fake (he is flying at you, so he bites) and a move into his closeout. 0 = he holds his spot.
- `hoops.pressFloorOn` 1: a showtime flush or a trick dunk pressed at the wrong moment pays at least what not pressing pays (showtime
  early 42 → 70 %, late 50 → 70 %; a mistimed trick pays the plain dunk). 0 = the old table.

## hoops-sound, 2026-11-12 (phase 11a "the sound of the court", part one; the owner has not heard these yet)

Group "Hoops · sound". Each is NEW, and its OFF value restores today's sound exactly. With all three switches off (`sampleSfxOn`,
`dribbleSoundOn`, `passCatchSoundOn` at 0) the game asks for and plays exactly the cues it did before, as synths, and fetches nothing.
The sounds are CC0 recordings (`public/audio/hoops/CREDITS.md`). Tests: `lib/babylon/audio/samples.test.ts`, `dribbleSound.test.ts`,
`SoundKit.samples.test.ts`.
- `hoops.sampleSfxOn` 1 (`audio/samples.ts`): in 1v1, 3v3 and the 3-point contest, recordings stand in for the synth swish (a nylon
  rustle: no CC0 net recording was found), rim rattle, squeak and cheer, the crowd bed (a 14 s murmur loop) and the two new cues
  (dribble, catch). They load after READY, about 250 KB. Until a cue's files are in, or if they fail, the cue plays its synth. Every
  recording goes through the same SFX or crowd bus, ducking, limiter, mute and phone/TV/headphones preset as the synths. 0 = synth only,
  nothing fetched. Still synth either way: the groan, whistle, score chime, whoosh, impacts, the body thud and the backboard.
- `hoops.dribbleSoundOn` 1 (`audio/dribbleSound.ts`, a watcher on the ball installed by `anim/ballCarry.ts`): the ball is heard each
  time it meets the floor, whoever moved it: every hoops handler's dribble (yours, the 1v1 rival, all six 3v3 bodies, the handle moves),
  the last bounce into a gather, a bounce pass, a rebound. Once per contact (one detector per ball; it re-arms only after the ball has
  risen 0.2 m). 0 = silent, as before.
- `hoops.dribbleSoundVol` 0.6: your dribble's level at a full-speed bounce (5 m/s, the hoops dribble at 2 bounces a second). A bounce
  plays at its speed's share of that, from 0.3x to 1.25x.
- `hoops.dribbleSoundAiK` 0.5: an AI handler's dribble as a share of yours (a ball no carry has, such as a rebound, plays at yours). Which carry is yours: the first hoops carry a mode mounts
  (assumption, true of 1v1, 3v3 and 3-Point today; `BallCarryOpts.soundRole` names it explicitly when the mode files are next edited).
- `hoops.passCatchSoundOn` 1 (`core/BallHandling.ts` PassFlight): a 3v3 pass is heard in the hands when it arrives. The throw still
  plays the menu click (`ThreeVThreeMode.ts` uiTick): that line belongs to the mode file, owned by hoops-p08 now, and is listed for after
  it. 0 = no catch sound, as before.
- `hoops.passCatchVol` 0.7: the catch's level.
Feel-check: 1v1, dribble in place and on the move; you should hear one bounce per dribble, louder on a hard crossover. 3v3, pass to a mate.
Measured (2026-11-12, `scripts/probes/hoops-sound/`: the real hoops screens on the show rig's site, phone profile, seed 7, SwiftShader):
- Dribble: 1v1, 12 game s: 15 floor contacts of the ball (read off its height alone), 15 bounce sounds, each on its contact's frame (14
  same frame, 1 a frame early), no extra sound, no double. 3v3, 12 game s: 18 contacts, 18 sounds, all on the frame, no double. By whose:
  1v1 player 2 / AI 12 / loose 1; 3v3 player 11 / AI 5 / loose 2.
- Loading: no hoops file is fetched before READY (the harness's own `#<mode>-ready` marker); all 24 (251 KB) arrive 0.03–0.18 s after it
  on this box, and the crowd bed switches to the recording.
- Levels (`loudness.mts`, rendered offline through SoundKit's own graph, the loudest 50 ms at the limiter): each recording within 2 dB of
  the synth it replaces (swish -48.7 / -48.0, rim -33.8 / -33.9, cheer about -35, bed -46); squeak -39 (its synth -71); bounce -38.5;
  catch -40. Chromium decodes the bed to exactly 14.000 s, so the loop is seamless.

## hoops-builder, 2026-11-12 (the hoops ratings; owner: "5 ratings … that really change how you play, within limits"; the owner has not felt these yet)

Group "Hoops · ratings" (`lib/babylon/hoops/ratings.ts`). A rating runs 40 to 90. Each band below is the change AT 90; at 40 the number
moves the other way by a quarter of it; at 50 nothing moves, whatever the band. Every one is NEW, and 0 takes that rating out of play
(`lib/babylon/hoops/ratings.test.ts` pins rating 50 = today and each edge). Casual runs only: a ranked, staked, arena, challenge, online or
party run plays today's numbers (and so does an agent / probe run). **Phase B (2026-11-12) wires them into 1v1 and 3v3** through
`lib/babylon/hoops/ratedPlay.ts`; the measured edges are `scripts/probes/hoops-builder/bands.mts`.
- `hoops.ratingsOn` 1: the ratings change play. 0 = every athlete plays today's numbers, in every run.
- `hoops.rateSpeedBand` 0.06: top speed (6.4 m/s → 6.78 at 90) and first-step acceleration ×1.06 at 90 (×0.985 at 40).
- `hoops.rateHandleBand` 20: the handle the moves read, 50 → 70 at 90 (45 at 40): the combo window 0.44 → 0.54 s and a tighter dribble.
  Moves stay unlocked for everyone (H2's `MOVES_UNLOCKED_GATE` is untouched).
- `hoops.rateReadBand` 0.15: the "moving the wrong way" line a move needs (rulebook `hoops.moveLeanMps` 0.6 m/s) ×0.85 at 90 (0.51 m/s).
- `hoops.rateGreenBand` 0.1: the jump-shot green ×1.10 at 90 (×0.975 at 40). The owner's 2026-10-20 rule: ratings widen the green in casual only.
- `hoops.rateFinishBand` 0.15: the contest a defender puts on a layup or a dunk ×0.85 at 90.
- `hoops.rateSlideBand` 0.06: the defensive slide ×1.06 at 90.
- `hoops.rateStealReachBand` 0.05: the hero's poke range (1v1 `STEAL_RANGE` and the 3v3 poke, both 1.6 m) ×1.05 at 90 (1.68 m).
- `hoops.rateBlockReachM` 0.04: block reach +0.04 m at 90.
- `hoops.heightReachMPerIn` 0.015: playing height, 6'0" to 6'8": the hero's block reach and his release height against a block +1.5 cm an
  inch over 6'4" (6'8" +6 cm, 6'0" −6 cm).
- `hoops.heightLookPerIn` 0.01 (phase B; owner 2026-11-12 "the body on screen follows the playing height"): the hero is DRAWN 1 % taller an
  inch over 6'4" (6'0" 96 %, 6'8" 104 %, the cosmetic clamp). Drawing only: while he is drawn scaled the modes read the ball on his hand on
  the standard frame (playFramePoint), so the size changes no outcome. Casual runs only; 0 = the standard body.

## move-feel, 2026-11-12 (the owner: "Find out why the movement still feels off?"; docs/MOVE-FEEL-DIAGNOSIS.md)

**Owner, 2026-11-17: "Turn all six on now."** The six values of the list below are the shipped defaults since then, each still a knob whose
off value restores the game before (TUNED, from → to): `hoops.camLeadEase` 0 → 1, `hoops.turnTrueArc` 0 → 1, `hoops.kickSec` 0 → 0.1 s,
`hoops.cutSec` 0 → 0.08 s, `hoops.gearBlendBand` 0 → 0.2, `hoops.stickSprintFallback` 1 → 0. The three H3a switches moved on the 1v1 / 3v3
ball handler only (`HANDLER_TURN_TRUE_ARC`, `HANDLER_KICK_SEC`, `HANDLER_CUT_SEC` in `GEARS_HANDLER`): the dunk approach (`GEARS_HOOPS`) keeps
0, as it keeps the release stick for every phase-1 number (**assumption:** the owner's six are about 1v1 / 3v3, the modes measured).
`RELEASE_STICK_PRESET` now carries all four movement ones at their old values, so one paste still puts the release stick back.

The section as written on 2026-11-12, when they were off:

Three NEW knobs, each **off by default (today's game exactly)**, each pinned in `lib/feel-panel/knobs.test.ts` and held by its own test:
- `hoops.gearBlendBand` 0 (group "Hoops · movement"; `core/HoopsStick.ts` HOOPS_GEAR_BLEND_BAND, the 1v1 / 3v3 handler only): past the
  stick's walk line (0.45) the jog starts at 85 % of its top, so a thumb on the line asks for 2.38 or 3.71 m/s (+56 %) a pixel apart. With
  a band the jog's target eases up from the walk's edge over that much more stick; full tilt and every stick past line + band are
  unchanged (`core/gearBand.test.ts`). Try 0.2.
- `hoops.stickSprintFallback` 1 (`core/PlayerSlot.ts`): as shipped, until a trigger has ever reported (a phone whose TURBO pad has not been
  touched, a keyboard before its first Shift) a stick past 0.85 IS the turbo: the same full push runs 6.2 m/s at the start of a game and
  4.3 m/s once TURBO has been touched, and the fallback sprint empties the tank in 2.9 s and drops to a jog by itself. 0 = the turbo is the
  button only (`core/PlayerSlot.sprintFallback.test.ts`). Try 0.
- `hoops.camLeadEase` 0 (group "Camera · follow"; `core/CameraDirector.ts` HOOPS_CAM_LEAD_EASE, 1v1 and 3v3 only): the hoops modes never
  took the eased look-ahead every other follow camera got in gameplay-clean P2 #10, so on a start, a stop, a cut or a turnaround the
  point the camera looks at jumps in one frame. 1 = it eases over `camera.leadEaseSec` (0.2 s) and grows to full by `camera.leadFullMps`
  (1 m/s) (`core/CameraDirector.hoopsLead.test.ts`). Try 1.

**Try these values** (2026-11-12; now the defaults — paste them with 0s / 1 to feel the old game). The first three are #311's H3a
switches that change no top speed, stop or distance — only how a change arrives:

```json
{ "hoops.turnTrueArc": 1, "hoops.kickSec": 0.1, "hoops.cutSec": 0.08,
  "hoops.camLeadEase": 1, "hoops.gearBlendBand": 0.2, "hoops.stickSprintFallback": 0 }
```

Measured (`scripts/probes/move-feel/stick-feel.mts`, the real DribbleController at 60 fps; `PRESET=try` is the first three): a 90° cut at a
jog turns 261 → 348 °/s over its first 100 ms and settles within 10° in 283 → 233 ms; at a sprint 203 → 275 °/s, 367 → 300 ms; the sprint
cut's one-frame brake 71 → 17 m/s²; the turbo kick's one-frame push 68 → 23 m/s²; starts, stops and top speeds unchanged (jog 90 % 250 ms,
stop 150 ms / 0.29 m, sprint stop 217 ms / 0.69 m). **assumption:** the bounds are safe, not tuned.

## hoops-flow, 2026-11-12 (owner decisions: "3v3 is first to 21 on a 4-minute clock", "any press skips a replay")

Group "Hoops · flow and pace". Both are the owner's own calls; each knob puts the old behaviour back exactly (tests pin both ends).
- `hoops.threeGameSec` 240 s (`modes/threevthreeOvertime.ts` `THREE_GAME_SEC`; it was `ThreeVThreeMode.ts` `POSSESSION_SEC` 90): the 3v3
  game clock. First to 21 still ends it outright; at the horn the leader wins; level at the horn is the sudden-death overtime as before
  (`hoops.overtime3v3Sec`, 30 s). Read when the game starts. The clock chip reads m:ss from a minute up ('4:00'), seconds under it. The
  MC's recorded 3v3 welcome names a ninety-second clock, so it is said only on a 90 s game until the lines are re-recorded. 90 = before.
  Feel-check: play a full PRO 3v3: does a comeback have room, and does the game still feel tight at the end?
- `hoops.replaySkipOn` 1 (`core/replaySkip.ts` `REPLAY_SKIP_ON`): during a hoops replay (1v1, 3v3, the 3-point money ball, the dunk
  contest's and the duel's cuts) any press ends it at once and the next possession starts: a button, the d-pad, a trigger pulled, a
  stick pushed out from rest (a dribble flick, the keyboard's dribble keys) or a tap on the court. The skipping press is the replay's:
  not a shot, not a dribble move (the right stick and a trigger are held back until let go); the walking stick is passed on, so a held
  stick moves you when the ball comes back. In the dunk contest A still hurries the judges and the d-pad still throws your
  celebration. 0 = only a button or d-pad press skips (the dunk cuts: A or B, a tap or Space), as before. Feel-check: 1v1, break his
  ankles, score, and flick the stick the moment the replay starts.


### Hoops · gathers (lane/hoops-gather, owner 2026-11-12: "good escape moves, good gathers and pick ups"; `docs/HOOPS-GATHER-ESCAPE-PLAN.md`)

All new numbers. Every switch ships OFF except `hoops.pickupReadOn`, turned ON with G2 (coordinator 2026-11-12, flagged); each switch's 0
restores the old behaviour exactly.
- `hoops.pickupReadOn` 1 (`anim/ballCarry.ts` `pickUp`, G1): on, a shot / finish / footwork pressed while the ball is low keeps the ball on
  its own bounce while the dribbling hand goes down `hoops.pickupReachM` 0.3 m to meet it, and takes it where they meet; the last bounce runs
  at most `hoops.pickupRateMax` 2× its pace so it never waits longer than `hoops.pickupWaitMaxSec` 0.2 s; a ball within
  `hoops.pickupTopGapM` 0.1 m of the top is taken at once (as before). Off: the ball is taken on the press frame wherever it is and flown up to
  the hand (measured: 57–94 cm off the palm when pressed near the floor). The meter and the body answer the press on its frame either way.
  The take is the ball within `hoops.pickupContactM` 0.04 m of the palm as drawn (past its radius); a hand that did not get all the way
  down gets the ball rising on to it for at most `hoops.pickupOverrunSec` 0.1 s more. When the shot wants the other hand, it comes to the
  ball's far side for the meeting (both hands on it), then takes it.
- `hoops.bufferFreshPressOn` 1 (`hoops/response/pressBuffer.ts` `BUFFER_FRESH_PRESS_ON`; FLAGGED, on by default): a shot press made while
  the body is committed (a shot, a dunk, a spin) waits the move out and fires as it ends (hoops-p01); with this on only a press that went
  down DURING the lock does. The press that started a shot is held through its own pump, so with it off (0, as before) the buffer replays
  it the frame the pump ends: measured on every pump the gather probe made (1v1 and 3v3), the step-through started one frame after the
  fake, the fake never showed, and the next squeeze became a double-tapped hop. On: the pump holds, and a squeeze inside its window
  (`STEP_THROUGH_SEC` 1.0 s) is the step-through. Feel-check: pump, wait, step through; and tap Square during a spin: it still shoots
  as the spin ends.
- `hoops.pumpBallHandOn` 1 (`hoops/response/pumpHold.ts` `PUMP_BALL_HAND_ON`; FLAGGED, on by default): the pump fake keeps the ball in
  the hands while its clip plays. The pump ends the shot, and the dribble used to restart on the very next frame from wherever the ball
  was: measured, once the pump showed at all (`hoops.bufferFreshPressOn`), the ball left the hand 2 frames after the pump and fell
  0.5-0.6 m loose through the pump clip before the step-through picked it up off the bounce. On: the dribble stays parked for the pump
  clip's length (a pick-up still reading the bounce is taken at the pump), then comes back as before if nothing follows. Off (0): as
  before. Feel-check: pump and wait: the ball stays at the chest through the fake; pump and step through: one carry, no drop.
- `hoops.pickupRateFloorHz` 2 Hz (`anim/ballCarry.ts` `PICKUP_RATE_FLOOR_HZ`; FLAGGED, on by default; the default is `HOOPS_DRIBBLE.hzFast`):
  the pick-up's harder last dribble (`hoops.pickupRateMax`) is counted from at least this rate. At a drive or a sprint the stride lock
  slows the bounce to one a stride (measured 0.5-1.5 Hz on the press), so twice THAT could not meet a low ball inside the 0.2 s wait
  and the pick-up fell back to the old take: on the 3v3 speed set 10 of 11 presses at 2.8 m/s or more were taken at once, a median
  35 cm off the palm, 3 of them yanked up from below the knee. 0 = counted from the bounce's own rate (as at G2). Feel-check: sprint at
  the rim and pull up off a low dribble: the hand meets the ball on its way up, no snatch.
- `hoops.releaseSnapEaseSec` 0.03 s (`anim/ballCarry.ts`, G2): the smoothing of the shooting wrist's snap at the release (58°). 0.03 is
  the value it always had (TUNED, unchanged): the wrist turns ~58° in one frame on every jumper. A longer ease spreads it over frames.
- `hoops.comboDunkOn` 1 (`core/ComboFinish.ts`, G4; FLAGGED 0 → 1, the owner asked for a euro step dunk; open: two arm pops in the
  footwork → dunk crossfade, 164°/frame on one euro and 126°/frame on one hop in the G4 runs): on, a euro or a hop step with the turbo held, at least `hoops.comboDunkMinMps`
  3.4 m/s at the press and its last plant inside dunk range (2.8 m) takes off into a dunk: the euro's cross gives the angle (the windmill
  at speed, the cradle without it), the hop's two feet none, a body in the way the double clutch (the drive dunk's own picker). Off:
  they end in a layup or a floater, as before.

## move-feel-2, 2026-11-17 (owner: "stick right runs a straight line while held"; "redesign the phone stick")

Two NEW knobs, **shipped ON** (assumption, flagged: the owner chose both; each knob's 0 restores the game before), pinned in
`lib/feel-panel/knobs.test.ts`, each held by its own test:
- `hoops.stickFrameHold` 1 (group "Hoops · movement"; `core/StickFrame.ts`, read in `OneVOneMode` camRel and `ThreeVThreeMode`'s wish): the
  camera's flat axes are captured when the stick leaves centre (past 0.2) and held while it stays out; the stick home, or the camera more
  than 75° from the held frame (a cut), takes the live camera again. Measured on the rig (a stick held still while the camera orbits the
  rim): the run bent 36° over a 1 s sprint and 4.6° over a 0.7 s cut leg → 0° and 0° (3v3 cut leg 0°). The trade: by the time you let go,
  "up" on the stick is the court direction it was when you pushed, up to the camera's turn since (18–35° a second held). 0 = the live camera
  every frame.
- `touch.floatStick` 1 (group "Hoops · movement"; `lib/babylon/ui/floatStick.ts`, TouchOverlay `FloatStick`; 1v1 and 3v3 only): a 172 × 136
  zone where the fixed stick sat; the stick's centre appears under the thumb, its base 144 px (1.5× the old 96), full speed at its rim, a
  10 % radial dead zone rescaled from 0. Measured (`scripts/probes/move-feel/phone-stick.mjs`, the real deck): thumb travel to full speed
  48 → 70 px upright (7.9 → 11.5 mm, assumption 6.1 px a mm), 40.8 → 61.2 px sideways (6.7 → 10.0 mm); a thumb landing 20 px off the
  stick's centre sent 0.42–0.49 (a jog) and now sends 0 (a standstill); a 30 px push sent full speed and now 0.35. No overlap with any other
  control, inside the stage, in both orientations. "The same push always the same speed": with `hoops.stickSprintFallback` 0 and
  `hoops.gearBlendBand` 0.2 (move-feel) the stick's scale has no hidden turbo and no step. 0 = the fixed 96 px stick.
- `hoops.escapeReadOn` 1 (`hoops/response/escapeRead.ts` `ESCAPE_READ_ON`, G3; FLAGGED, on; 1v1): the step-back (the hop-back escape)
  reads the man, never a roll: a man on his heels (giving ground toward the rim faster than `hoops.moveLeanMps`, the backpedal that cuts
  a drive off) or off balance is beaten and late by `hoops.escapeLateSec`; a set man, or one coming at you, is not (he mirrors, as before;
  the ball is safe). Measured (1v1, the step-back off a drive, the stick let go): 2.74-2.84 m from him 0.8 s later (+1.58-1.74 m) against
  1.77-1.91 m with no read; against a set man +0.58-0.73 m, the same as no read. Off (0): as before. Feel-check: drive, he backs off,
  step back: the space is yours; step back on a man standing in front of you: he is still there.
- `hoops.escapeLateSec` 0.7 s (G3): how long a beaten man brakes and stands before he recovers: the same as a man a move shook
  (`ANKLE_BREAK_STUN_SEC`). Measured: 0.45 s bought nothing over no read (the man braked onto the hop and closed again inside 0.8 s).
- `hoops.trapReadOn` 1 (G3; ON since the owner's answer 2026-11-17, FLAGGED): in a 3v3 double team on the ball, a crossing move
  (crossover, behind-the-back, between-the-legs: a move with a sideways body) reads both men: SPLIT when a body fits between them (with
  the squeeze, 1.6 m apart, plus `hoops.trapGapMinM` 0 m): both men late; STRIPPED when it is thrown into the closed side, a trapper
  inside `hoops.escapeStripReachM` 1.5 m on the side the ball goes (the owner's rule: an escape into the closed side of a trap is a
  steal); otherwise a man who bit is late. Measured (3v3 trap trials, the crossover and the behind-the-back, 5 each): with the squeeze,
  5 splits and 4 steals of 9 reads; without it (2.2 m), 2 splits, 6 steals, 2 open. A split leaves the second man 1.5-2.6 m off in 0.8 s;
  the near man is still at 1.1-1.5 m. Off (0): as before.
- `hoops.trapSqueezeOn` 1, `hoops.trapSqueezeM` 0.8 m, `hoops.trapSqueezeSec` 0.6 s (owner 2026-11-17: "let the handler slip between two
  defenders ~1.6 m apart"): for the split's 0.6 s the handler meets the two trappers at 0.8 m centre to centre instead of the bodies'
  1.10 m stand-off (no contact event), so two men 1.6 m apart can be split. Off: the stand-off holds and a split needs 2.2 m.
- `hoops.dunkGatherOn` 1 (`hoops/response/dunkGather.ts`, owner 2026-11-17: "drive dunk — gather, then go up"; FLAGGED, on): a sprint
  squeeze in dunk range gathers first — the last dribble meets the hands (the pick-up) — and the plant and take-off come when the ball is
  in them, at most `hoops.dunkGatherMaxSec` 0.3 s after the press (a ball near the top goes up at once, as before). Measured (1v1 poster
  dunks and 3v3 sprint dunks): the gathered dunks took the ball 1.7-12.5 cm off the palm, no yank (with it off the low ones were 59-72 cm,
  yanked); the take-off came 100-267 ms after the press (today: on the press). Off: up on the press, as before.
- `hoops.pumpEndsDribbleOn` 1 (`hoops/response/pumpHold.ts`, owner 2026-11-17: "a pump fake ends the dribble, like real basketball";
  FLAGGED, on; this overrides phase 3's assumption that the dribble comes back, #601): after a pump the ball stays in the hands (the
  chest hold) and the feet are set; no dribble move; the shot, the pass or the step-through only. Measured (a standing pump, then a
  crossover flick 1.2 s later): on, 3 of 3 in 1v1 and 3 of 3 in 3v3 kept the ball in the hands for all 66 recorded frames, no move; the
  step-through on the squeeze still comes (4 of 4). Off: the crossover played and the ball went back to the floor. Off: the dribble comes
  back when the pump clip ends.

## kit-tight, 2026-11-18 (owner: "make the clothes appear to be skin tight and not baggy ... right now it looks poofy")

Group **Kit · fit**. A look slider, not a feel number: it moves no body, no bone and no timing.

- `kit.fitTightness` **0** (the shipped value is chosen from the browser rig and the pictures; 0 = today exactly): how close the worn
  kit tee / tank and shorts sit on the body. Today they stand about 3–4 cm off the skin (the garment files 2–2.5 cm, plus the runtime
  lift and edge flare). Each vertex further than 8 mm off is pulled toward the skin by this share of the excess, once, when the body
  mask is fitted; the pull fades out near the hems, cuffs, armholes and leg openings, where the skin is still drawn. Kit packs (the
  football jersey) and the Creator's built clothes are not touched. `lib/babylon/core/fitTight.ts` `FIT_TIGHTNESS` (with `FIT_FLOOR`
  8 mm and `FIT_EDGE_BAND` 7 cm).
- `kit.inseamShade` **0.55 — the coordinator's reversible default, 2026-11-18 (option (a); flagged to the owner)** (new; 0 = as before,
  no texture): how much darker the one-piece short's cloth between the legs is, a gusset panel, so its stretch in a stride reads
  as a seam (KIT-FIT-PLAN §12.3: no weight or shape change removed it). A texture made from the short's own UVs and weights; no
  geometry, UV, bone or vertex-data change. `lib/babylon/core/inseamShade.ts` `INSEAM_SHADE`.
- `kit.setLiftScale` **0.5 — owner 2026-11-18 pick (3) from the contact sheet** (new; 1 = today's numbers): the runtime lift
  (`GARMENT_INFLATE` 13 mm tops / 20 mm shorts) and edge flare on the Blender-made garment sets ONLY (the one-piece short, the new
  jerseys); every other garment takes today's. `lib/babylon/core/fitTight.ts` `SET_LIFT_SCALE`.

## kit-mac-jobs, 2026-11-18 (owner: "The clothes are the biggest eye sore immediately"; "skin tight and not baggy, or more natural")

Group "Kit · garments". NEW; both ship at 0, which loads nothing new and leaves every body exactly as before. They apply to the
next body a scene loads (the garments go into the loaded file once, before any spawn is cloned from it). The garments are the
owner's two Blender jobs, made headless from the free MakeHuman garments (docs/SHORTS-BUILD-STEPS.md, docs/JERSEY-BUILD-STEPS.md;
`scripts/avatar/mpfb/onepiece-shorts.py`, `jersey.py`, `fit-outfit.py`, `scripts/avatar/kit-fit/graft.ts`); the files are
`public/models/kits/sets/` and no body file changes.
- `kit.onePieceShorts` **1 — owner 2026-11-18 pick (3) from the contact sheet** (was 0) (`core/kitGarmentSet.ts` `ONE_PIECE_SHORTS`): 1 = the kit bodies (Closet, games, phone files) wear the
  one-piece court short: one piece of cloth with a gusset 2.5 cm under the crotch, fitted to the legs and seat, in place of the
  three pieces whose legs reached 10 cm into each other. Both short items (`shorts_court`, `shorts_glitch`) take it.
- `kit.newJerseys` **1 — owner 2026-11-18 pick (3) from the contact sheet** (was 0) (`core/sportKitDefaults.ts` `NEW_JERSEYS`): 1 = the kit bodies carry `top_basketball` (the sleeveless jersey
  from the MakeHuman tee, the default top in 1v1, 3v3, the dunk modes, 3-Point and the carnival) and `top_football` (from the
  MakeHuman polo; the body now carries it, so the Meshy football pack is not fetched). A Closet pick still wins.
- MEASURED (KIT-FIT-PLAN §11): with either knob on, more skin shows through in the game (the basketball jersey about twice,
  the short 2-5x in its slot); the football jersey cuts the pack's torn edges 25x but lets 11-13 % more skin through. The owner judged
  by eye instead (KIT-FIT-PLAN §12.2): both ship at 1, with `kit.setLiftScale` 0.5.

## hoops-items, 2026-11-18 (the basketball items the gather, escape, sound and perf lanes left open; the owner has not felt or heard these)

Each knob is NEW and its off value restores the game as it was (tests pin both sides). Probes: `scripts/probes/hoops-items/`.

**The 3v3 step-back (group "Hoops · gathers").** Measured on the hoops-gap rig (`stepback.mjs` over `hoops-gather/trials.mjs SET=g3`):
the press moves the body just as fast in 3v3 as in 1v1 (the root leaves 2-3 frames after the flick in both, 2 m/s by frame 4 in 3v3 and
5 in 1v1; the step-back clip fades in over the same 0.12 s, `moveFadeSec`, the same call in both modes). What was "late" is the man: in
1v1 the read beats a backpedalling man and he keeps going (3.7 → 1.7 m/s over 0.8 s), so a step-back off a drive gains +1.64 m; in 3v3
nobody was read and the man recovered at once: +0.58 m. After (5 trials a side, the same seed): **+1.66 m** (1.35-1.75).
- `hoops.escapeRead3v3On` 1: the 1v1 read (`stepBackRead`: off balance, or on his heels) in 3v3, with `hoops.escapeLateSec` 0.7 s. The
  beaten man is not frozen (a 3v3 stun zeroes his speed in the frame — why the first try cost space); he gets a late reaction instead.
- `hoops.escapeLateCarry` 0.7: through the late window he carries his own backpedal at 0.7 of his speed (the 1v1 man's average), then
  stops and recovers. 0 = he brakes at once and stands (measured: +0.73 m, he stood inside 0.2 s).
A set man, or one coming at you, is not beaten (the standing step-back against a man at his 2 m cushion: −0.8 m with or without, he
closes; the man who bit by stepping up: 0, the same).

**Sound (group "Hoops · sound"; `lib/babylon/audio/hoopsSfx.ts`).**
- `hoops.passThrowQuietOn` 1: a 3v3 pass no longer plays the menu click on the throw; it is heard in the hands that catch it, and a sling
  pass still whooshes. 0 = the click.
- `hoops.driftSqueakOn` 1: the DRIFT plays a shoe squeak (the hardest scuff: volume 0.26, pitch 1.12) instead of the net swish (0.8, 0.4).
  About 5 dB louder than the swish was (−51 against −55 dB at the limiter): the owner's ear decides.
- `hoops.glassSoundOn` 1: the backboard kiss has its own cue, `glass` — the CC0 "Ball against wall" already in the set (`bounce_6`,
  BigSoundBank s1825; one file, fetched once for both cues) with its own synth as the fallback — at the level the old kiss played (the
  thud at pitch 1.5, −30.6 dB; the recording's gain 2.62 measured by `hoops-sound/loudness.mts`). 1v1, 3v3 and the 3-point contest. 0 = the thud.

**The d-pad (group "Hoops · movement").**
- `touch.dpadTapOn` 1 (`lib/babylon/ui/dpadTap.ts`): every d-pad arrow is at least 44 px AS DRAWN (`dpad.mjs`, a 390 × 844 phone and
  sideways): a row of four 44 px arrows upright, a cross of 52 px arms sideways (the compact deck draws at 0.85: 44.2 px). Before: 24 px,
  drawn 23.3 upright on 1v1 / 3v3 and 20.4 sideways. On 1v1 and 3v3, where the d-pad is not a verb (1v1 reads none, 3v3 only says MOVE
  WITH THE STICK), a 44 px row upright covered the TURBO pad, so there it is a hollow, unpressable cross in the old 72 px place (the owner's
  rule for an unused slot, 2026-09-05), and the floating stick and TURBO stay exactly where they were. 0 = the old 24 px cross everywhere.

**The shot meter under `?engine=webgpu` (group "Hoops · phone budget").**
- `perf.meterWgslOn` 1 (`visual/ShotMeter3D.ts`): under WebGPU the 3D meter is drawn by a WGSL twin of its shader (the same six layers);
  if it does not compile on a device, a plain bar in the fill colour is drawn instead of nothing. WebGL is byte-identical (the GLSL is
  pinned to its hash, the WebGL material built with exactly its old options). 0 = as before (missing under WebGPU). Not verified on a
  GPU: this box's WebGPU loses its device in about a second (PHONE-PERF-CHECK), so the owner's phone is the first real test.

**Moves: the hands (group "Hoops · handle (rest)").**
- `hoops.moveHandEaseOn` 1 (FLAGGED, on), `hoops.moveHandRateDeg` 1800 °/s (`anim/MoveEase.ts`): the arm ease (#314) extended to the hand
  bones. The behind-the-back's whip is the HAND, which the arm ease never held: measured on the rig (`whip.mjs`, the retreat and the BTB
  slide, 3 trials each), the ball hand's worst turn in one frame 125-132° → 30° in 1v1 and 131° → 30° in 3v3; the ball's path and its
  contact with the hand unchanged (the hand bone's position is not touched, only its turn). The clip's keys are untouched (GATE 0). The
  arms' own limit (1800 °/s) is the hands'. 0 = the hands as the layers wrote them, as before.
- **The hop step's feet: not curable at runtime — a clip job** (docs/HOOPS-GATHER-ESCAPE-PLAN.md, hoops-items): at the take-off the
  planted foot slides 6-13 cm a frame (3v3 rig) while the root moves 3-6, because the clip folds the legs up under the body.

## coast-islands, 2026-11-18 (the Coast & Islands zone, phase A; docs/COAST-ISLANDS-PLAN.md; NEW, no shipped number moved)

Group **Coast · zone**. Every row is new behaviour in the new zone; nothing outside `/play/coast` reads them. The zone walks on the
Adventure host's movement and camera exactly as the Venice hub does: no movement or camera number was touched.

- `coast.streamOn` 1 (`lib/adventure/coast/zoneView.ts`): the zone streams its 64 m pieces. 0 = every piece at full detail with every
  prop, the phone-budget control the guard (`scripts/coast-zone-budget-tests.ts`) and the rig (`scripts/probes/coast-islands/zone-rig.mts`)
  compare against.
- `coast.streamFull` 1, `coast.streamLod` 2, `coast.streamKeep` 1 (`lib/adventure/coast/zoneLayout.ts`): the rings, in pieces round
  yours — the full 3 × 3, the low-detail 5 × 5 (the plan's phone rule, docs/VENICE-HUB-PLAN.md §3) — and the hysteresis before a piece
  drops its detail. Bounds are assumptions until felt.
- `coast.deepWaterTurnBack` 1 (`lib/adventure/coast/zoneWorld.ts`): a body that ends a frame over water deeper than you can wade
  (0.85 m) goes back to the last place it could stand. On the ground the deep water is already a wall to the movement sim; this
  catches a jump off the dock. 0 = off (a probe that wants the raw sim).

## coast-b, 2026-11-18 (the Coast & Islands zone, phase B: the partner, the creatures, the log; NEW, no shipped number moved)

Group **Coast · zone**. The partner is the Adventure's own (its brain, its speed, its follow slot are untouched); these are the
zone's rules around it, and the creatures and the log, all new. Each 0 restores phase A.

- `coast.partnerOn` 1 (`lib/adventure/coast/zonePartner.ts`): one partner walks with you — the Adventure save's own, or the
  Adventure's default creature (strideraptor) on loan, never written to the save. 0 = you walk alone.
- `coast.partnerCatchupM` 24 m: left this far behind (on a flat-out sprint you reach 14 m/s, the partner about 10.5 m/s), it
  reappears 3 m behind you on your own path. The story's own catch-up is 32 m; the zone's 3 × 3 full-detail ring is 192 m wide.
- `coast.partnerStuckSec` 1 s: blocked (under 0.5 m/s) for this long while more than 6 m behind, it reappears on your path. The
  brain walks straight at its follow slot and has no path-finding.
- `coast.creaturesOn` 1 (`lib/adventure/coast/zoneCreatures.ts`): four placeholder creatures wander near home. 0 = none.
- `coast.logSeenM` 16 m, `coast.logMeetM` 3 m: how close you come for a creature to go in your log as seen, and as met.

## coast-d, 2026-11-18 (the Coast & Islands zone, phase D: the harbour town, the sports spots, the side quests; NEW)

Group **Coast · zone**. All new; each off restores phase B.

- `coast.streamSliced` 0 (`lib/adventure/coast/zoneView.ts`; lane/coast-f, NEW): crossing into a 64 m piece used to build the newly full pieces' fine ground and refresh all seven prop models in that one frame; now the coarse ground stands in and the work runs one job a frame (the full ring's fine ground first, then one prop model, then load-ahead). The load (the first stream) still builds at once. **Off by default, no measured win on the rig; try on a real phone** (3 runs a side: worst frame 1.52–1.79 s against 1.44–2.30 s, p95 574–632 ms against 511–606 ms). 0 = phases A–D.
- `coast.zoneGrow` 1 (`lib/adventure/coast/zoneLayout.ts`; lane/coast-f, NEW): the zone grows toward the plan's 768 m by the 2 × 2 block of 64 m pieces north-west of Reef Rock — mostly open sea, a sandbank (crest 0.55 m under, wadeable) from Reef Rock's west shore, and Gull Key, a 15 m palm islet. The grid gained two columns west (x −320 … −192); only that block of them is zone. 0 = the 6 × 6 zone of phases A–D.
- `coast.prewarmLate` 0 (`lib/adventure/coast/zoneView.ts`, `zoneTownView.ts`; lane/coast-f, NEW): the models that land after the load (the seven prop models, the market kit, each townsperson's body) have their shaders — lit, shadow depth, instanced, skinned — compiled as they land (`core/hitchProbe` prewarmMeshes, the harness's own phone pre-warm for late meshes), not on the frame they first come into view mid-walk (measured: one such first sight compiled for 3.4 s on the rig). **Ships 0**: measured 3 runs a side, it doubled the rig's compile time (5.1–5.2 s against 1.9–2.7 s: it compiles every variant a mesh could draw) and the worst frame was no better. 0 = phases A–D.
- `coast.townOn` 1 (`lib/adventure/coast/zoneTown.ts`): the harbour town beside the dock (four houses you cannot walk through,
  the shipped Venice boardwalk kit as the market strip, the street). 0 = the bare beach, and no quests.
- `coast.townsfolk` 4: how many townsfolk stand in town (the Venice watchers' roster bodies; each is a skinned body with its own
  textures, measured on the phone rig). 0–4; the first three give the quests.
- `coast.townLoadAfterSec` 0.5 s: the market kit and the townsfolk's bodies start loading this long after the zone is playable, not during its load (measured: loading them with the zone made it playable about 5 s later on the rig). 0 = with the zone. New (coast-d), [TUNE].
- `coast.sportsOn` 1: the sports spots (surf, beach volleyball, golf, the kart) open their games in one tap and the end screen
  brings you back to the spot. 0 = none.
- `coast.questsOn` 1 (`lib/adventure/coast/zoneQuests.ts`): the townsfolk give three quests, saved in the Adventure save like the
  creature log. 0 = they only say hello.
- `coast.rideRule` **0** (`lib/adventure/coast/zoneRide.ts` `COAST_RIDE_RULE`; lane/open-world-2, open-world pass phase 2, NEW, ships
  OFF): riding your partner on the Coast. 1 = the Adventure's own rule (a creature carries you from its rideable stage). 2 = any
  creature partner carries you here, the loaned default too. While you ride, the mount swims: water is a floor 0.5 m under the
  surface (`zoneWorld.ts` `SWIM_DRAFT`) and not a wall, so you ride straight across between the islands; the dismount press is
  dropped over water you cannot stand in. No movement or camera number changes: the mount's pace and the ride camera are the
  Adventure's. Held headless on the real host (`zoneRide.test.ts`, with controls for 0 and 1). NOT yet seen on screen.
- `coast.wayfinding` **0** (`lib/adventure/coast/zoneWayfinding.ts` `COAST_WAYFINDING`; open-world pass phase 3, NEW, ships OFF): the
  Coast's mini-map (`app/play/coast/wayfinding.tsx`), top centre: the land and wadeable shallows sampled from the ground itself, the
  dock, the bridge, the boat, the sports spots, the townsfolk with a quest on offer, and you. Your quest's goal is a gold ring with a
  dashed line to it (a taken quest's place; with none taken, the nearest quest giver). 120 x 90 px. NOT yet seen on a phone: where it
  sits against the Log and Quests buttons is unjudged.
- `coast.richGround` **0** (`lib/adventure/coast/zoneDressing.ts` `COAST_RICH_GROUND`; open-world pass phase 4, NEW, ships OFF): the
  Coast's richer ground. Colour only (no triangles): the sand and grass vary across the land, a tide line, worn paths between the
  places the quests send you, the sandbar and sandbank crests paler through the water, reef patches round Reef Rock. More dressing
  from the same seven Kenney models (no new file; 126 props, +6,312 triangles at the worst place, against a 42,900 guard): undergrowth behind the dunes, a back grove, scree on Reef Rock, brush on
  Gull Key, tall marker rocks down both wading lines. Its look numbers are `GROUND_LOOK` and `MARKER` in that file. NOT yet seen;
  its triangle cost is measured in `zoneDressing.test.ts`. Read at load: reload to apply.
- `coast.assetDetail` **0** (`lib/adventure/coast/zoneAssets.ts` `COAST_ASSET_DETAIL`; open-world pass phase 5, NEW, ships OFF): the
  Coast's built things, detailed with small coloured boxes merged into the meshes that already draw (no new file, texture or draw):
  each house gets a plinth, windows with frames and flower boxes, a step, an awning and a chimney; the boat gets cabin windows, rails,
  a mast with a pennant, a life ring, fenders and a bench; every third deck post gets a lantern; the surf break a board rack, the beach
  net its strings, the tee its markers and cup, the kart gantry its start lights. NOT yet seen. The lanterns and the markers ride the
  town's mesh, so `coast.townOn` 0 drops them. Read at load: reload to apply.
- `coast.creatureAware` **0** (`lib/adventure/coast/zoneCreatures.ts` `COAST_CREATURE_AWARE`; open-world pass phase 6, NEW, ships OFF):
  the Coast's creatures notice you, each by its temper. Curious (Shellhopper): it comes over and stops 2.2 m off. Shy (Ember Gull,
  Palm Glider): it stands and watches while you walk up, bolts if you run within 11 m, settles after 2.5 s. Still (Reef Stone): it
  turns to keep you in view. Every one can still be met by walking up. Its numbers are `AWARE` in that file. NOT yet seen.
- `coast.gulls` **0** (`lib/adventure/coast/zoneAmbient.ts` `COAST_GULLS`; open-world pass phase 6, NEW, ships at none): how many gulls
  (0 to 16) wheel over the Landing, Gull Key, Reef Rock, Palm Key and the surf. One mesh, thin instances, two triangles a gull, one
  draw. Its numbers are `GULL` in that file. NOT yet seen. Read at load: reload to apply.
- `coast.seaGlass` **0** (`lib/adventure/coast/zoneFinds.ts` `COAST_SEA_GLASS`; open-world pass phase 7, NEW, ships OFF): twenty pieces
  of sea glass to find, on every landform (beach, dunes, back grove, town, Palm Key, the sandbar, Reef Rock, the sandbank, Gull
  Key). Each lies at the nearest point to its target that can be walked to from the Landing. Walk within 1.3 m to keep it; the
  page shows the count (top left) and a note. Saved in the Adventure save as one flag, `coast.glass` (a bit a piece). One mesh, thin
  instances, 8 triangles a gem (`GEM` in `zoneFindsView.ts`). NOT yet played or seen. Read at load: reload to apply.
- `coast.playedProof` **1** (`lib/adventure/coast/spotReturn.ts` `COAST_PLAYED_PROOF`; open-world pass phase 8, NEW, ships ON): an
  arrival at a sports spot counts as "played a game there" only with the ticket the game's end screen leaves (the spot and the time,
  good for 15 minutes, spent by setting out for the next game). 0 = any arrival with the spot in the address counts, as phase D
  shipped (typing the address finished the beach net's quest). With storage that cannot keep a ticket the arrival still counts.
- `coast.richSound` **0** (`lib/adventure/coast/zoneSound.ts` `COAST_RICH_SOUND`; open-world pass phase 9, NEW, ships OFF): a cue for
  each thing that happens on the Coast (a creature seen, met; a quest done; a spot stepped into; on and off your partner; sea glass,
  and the last piece), from SoundKit's own synths (`EVENT_CUE` in that file), and birdsong under the palms (`BIRDS`: full within 8 m
  of a palm, none past 32 m, none on the wet sand or the water). No new audio file. NOT yet heard. Needs `coast.oceanBed` 1.

## hoops-followups, 2026-11-19 (the two items the hoops-items lane left: the 3v3 worst frame after the body merge, every-screen on the two hoops pages)

Group "Hoops · phone budget". NEW; its off value restores the old build exactly (tests pin both sides). Probes: `scripts/probes/hoops-followups/`.
- `perf.shadowBakeAtStart` 1 (`scene/ShadowCache.ts` `settle()`, called once from `core/ModeHarness.ts` at the START press; every
  mode on the phone tier): the phone shadow cache watches the scene for 1 s after loading, then bakes the still scenery once. A START
  press inside that second used to leave the rest of the watch in play (every shadow redrawn each frame: 59 shadow draws against 29)
  and the bake on a play frame, which on 3v3 was the worst frame of the run when it fell on a full-court frame: 207 draws against a
  row of 208 (2 of 12 runs on the rig, `perf3v3.sh`; the hoops-items lane saw 209). Now the press ends the watch and the bake runs
  on the first frame of play, under the intro camera (measured 150 draws): worst frame 194 in every run (6 runs). Nothing in a mode
  moves before START, so the rest of the watch was watching play, not scenery. 0 = the full watch, as before (re-measured: 207).

Not a knob: the MIX / MC / CC chips over the court (`components/games/mic-caption.tsx`) were 22 px tall tap targets; each is now a
see-through 44 px box with the chip drawn inside it as before (1v1, 3v3, 3-Point, the carnival, the dunk duel; the dunk's stacked
chips unchanged). Nothing drawn moves.

## kit-numbers, 2026-11-19 (the player's number and name on the new court jerseys)

Group **Kit · fit**. A look switch: it moves no body, no bone and no timing.

- `kit.jerseyDecals` **1** (new; 0 = a blank jersey, as before — and the floating back plate for a player with a number, as before):
  the new basketball and football jerseys (`kit.newJerseys`) print the player's number small on the chest and large on the back,
  with the name across the back, in their own `decal` UV map, mixed over the tinted cloth (light ink on a dark jersey, dark on a
  light one). Any other top keeps the plate. `lib/babylon/core/jerseyDecals.ts` `JERSEY_DECALS`. assumption: a player who never
  set a number prints the default jersey's 0, no name.

## kit-jersey-fix, 2026-11-19 (the dark marks on the new basketball jersey's lower back)

- `kit.layerGap` **0 (ships off; 0 = as before)**: metres the worn short is held UNDER the worn top where the top covers it. The
  marks are the one-piece short showing through the jersey (hiding the shorts on the rig removes them): the runtime lift is
  20 mm a short against 13 a top. 0.006 removes them on the rig pictures, but fails the 10.1a bar by noise-level margins
  (KIT-FIT-PLAN §14), so it ships off for the owner to judge. `lib/babylon/core/fitTight.ts` `LAYER_GAP`.

## hoops-cam, 2026-11-21 (the 1v1 high sideline camera)

Owner, 2026-11-21: "There needs to be improvements to the camera in the 1v1 mode. When it follows it's hard to play. When it's
stationary like 2k high camera angle it's easier." Group **Hoops · camera**. Every number is NEW (the owner has not felt them);
all in `lib/babylon/core/HighSidelineCam.ts`.

- `hoops.oneVOneCam` **1 (ships ON, owner's ask)**: the 1v1 play camera is the high sideline view. It stands high, behind the play
  and swung toward the +x sideline, and it never turns: it only slides (trucks), slowly and critically damped, after the midpoint of
  the two players, and backs away along its own look when both players and the rim cannot fit across the screen (a phone held
  upright). So screen-up is always toward the rim and a stick direction keeps its meaning for the whole game. **0 = the follow
  camera exactly as it shipped** (unit-tested frame for frame). In a game, SELECT on a pad or C on a keyboard switches between the
  two for that run (it was the follow ↔ fixed debug switch, which did nothing useful in 1v1). `ONEVONE_CAM`.
- `hoops.highCamHeightM` **6.8 m** — the eye's height. `HIGH_CAM_HEIGHT_M`.
- `hoops.highCamDistM` **11.2 m** — the eye's ground distance back from its aim point. `HIGH_CAM_DIST_M`.
- `hoops.highCamSideDeg` **32°** — the swing off the court's long axis toward the sideline (0 behind the play, 90 side on; past 45
  up on the stick stops being toward the rim). `HIGH_CAM_SIDE_DEG`.
- `hoops.highCamFocusM` **3.8 m** — the resting aim point, out from the rim on the long axis. `HIGH_CAM_FOCUS_M`.
- `hoops.highCamPanShare` **0.3** — the share of the play's offset it slides after. `HIGH_CAM_PAN_SHARE`.
- `hoops.highCamPanSec` **0.55 s** — the slide's time constant (critically damped: no overshoot). `HIGH_CAM_PAN_SEC`.
- `hoops.highCamMargin` **0.14** — the share of half the screen kept clear at the left and right edges. `HIGH_CAM_MARGIN`.
- `hoops.highCamPullMax` **1.6×** — the most it backs away to fit. `HIGH_CAM_PULL_MAX`.
- `hoops.highCamPortraitLift` **0.34** — on a phone held upright, the share of the screen's height at the bottom (the touch buttons) the
  players' feet are kept above (0.1 on a wide screen, `HIGH_CAM_BAND_WIDE`; blended by the screen's shape). `HIGH_CAM_PORTRAIT_LIFT`.

Not knobs (same file): `HIGH_CAM_PUNCH` 0.25 (the share of a camera punch this view takes), `HIGH_CAM_TARGET_Y` 1.0 m (the aim
height), `HIGH_CAM_DEPTH_IN_M` / `HIGH_CAM_DEPTH_OUT_M` 1.5 / 4.5 m (how far the slide may go toward and away from the rim),
`HIGH_CAM_BAND_WIDE` 0.1, and the clear-view guard: `HIGH_CAM_PULL_MIN` 0.45 (the closest the eye comes in along its look when scenery
stands in the way: a palm's crown, a tree) and `HIGH_CAM_CLEAR_M` 0.8 m (room kept in front of it).
How it stays on the play without chasing it: a possession reset glides when the new spots are already on screen and cuts when they
are not (the check-up, deep past the arc); while a player or the rim is off its spot the slide runs at `HIGH_CAM_CATCHUP` 0.4 of its
time constant; and the EDGE PUSH slides the truck with the hero (as fast as he runs) whenever he reaches `HIGH_CAM_EDGE` 0.92 of the
half-screen (at most `HIGH_CAM_PUSH_MPS` 9 m/s, so it is a slide, never a jump), so a sprint across an upright phone never leaves the
frame. The venue's box is one of the fit's own limits (the side slide and the back-away stay inside it, and it may come in along its
look, down to `HIGH_CAM_PULL_MIN`, when only that fits); the eye stays out of any prop's box (`HIGH_PROP_BOX_M` 25 m across at most,
`HIGH_BOX_ROOM_M` 0.3 m of room). None of these turns the view.
3v3, the dunk and 3-Point keep their cameras. **assumption:** the bounds are safe, not tuned.

## improve-camera, 2026-11-22 (phase 8 of docs/IMPROVE-10-PHASE-AUDIT.md: the hoops high camera)

Group **Hoops · camera**, all in `lib/babylon/core/HighSidelineCam.ts`. Four NEW knobs; no existing number moved. Each has an off
value that gives back the view exactly as hoops-cam shipped it (unit-tested).

- `hoops.highCamRoomOn` **1** — on a court whose venue box is tighter than the court needs (Canopy Court and Blossom Park stand on a
  16 × 19 m ground), the 1v1 high view may stand as far out as the 3-Point camera already does at the same courts (x ±17 m, z −8..22 m
  round the rim: `HIGH_CAM_ROOM_SIDE_M` 17, `HIGH_CAM_ROOM_BACK_M` 7.4, `HIGH_CAM_ROOM_OUT_M` 22.6, ThreePointMode's camera box). Before,
  the eye was held on the court, so on a phone held upright the rim went off the side while defending deep past the arc, and the hero
  went off the edge in the +x corner. The clear-view guard still keeps the eye out of and in front of trees. 0 = the venue box, as before.
  `HIGH_CAM_ROOM_ON`. Measured with the lead below (rig, 3 runs a side, upright phone): rim on screen Canopy 73-89% -> 100%,
  Blossom 57-83% -> 100%, Venice 95% -> 100%; both players and the rim on screen Canopy 74-85% -> 98-100%, Blossom 55-71% ->
  99.9-100%, Venice 96% -> 99.8-100%. Desktop and a phone on its side: 100% before and after at all three.
- `hoops.highCamZoomMax` **1.6×** — when the hero, the rival and the rim still do not fit after it backs away (scenery or the box stops
  it), the lens widens — a zoom out, never a turn — only as far as needed, through the same soft slide, and back; the rim is let go only
  after that. A fallback: on the rig (Canopy and Venice, every tier, 18 runs) the room and the lead fitted everything and the lens never
  widened. 1 = never. `HIGH_CAM_ZOOM_MAX`.
- `hoops.highCamLeadSec` **0.35 s** — the fit also keeps where each player will be this far ahead (his last frame's velocity, at most
  `HIGH_CAM_LEAD_MPS` 9 m/s), so the slide sets off before a sprint reaches the edge instead of chasing it (on the rig, the drive to the
  +x corner on an upright phone lost the rim off the far side for 0.6 s). Lead points are let go first. 0 = as before.
  `HIGH_CAM_LEAD_SEC`.
- `hoops.threeVThreeCam` **0 (ships OFF: the owner's feel call)** — 1 = the 1v1 high view in 3v3: the same court, it slides after the
  middle of all six and keeps every player head to feet, and the rim, on screen (the rim is let go first, the hero never); it never
  turns. SELECT or C switches to the follow for the run, as in 1v1. 0 = the 3v3 follow camera exactly as shipped. `THREEVTHREE_CAM`.
  Measured (rig, 3 runs a side, 2026-11-23): all six players and the rim on screen, desktop 29-50% -> 100%, phone on its side
  76-84% -> 98-99%, phone upright 29-32% -> 34-56% (six bodies do not fit a narrow upright screen; the rim is let go first); the
  smallest player is drawn smaller (desktop 0.15-0.17 -> 0.13 of the screen height, upright 0.14-0.16 -> 0.11-0.12). For a team
  game the clear-view guard reads a mesh whose box holds the court (3v3's cage frame and light masts) as the court, not a prop.

## hoops-play, 2026-11-21 (owner: "Gameplay could still be improved greatly"; docs/HOOPS-PLAY-AUDIT.md; the owner has not felt these yet)

Three NEW switches, each **1 = on, 0 = today's game exactly** (tests pin both ends). No existing tuned number moved. Measured on the
hoops-gap rig (natural games, the scripted player on both ends, PRO, five seeds a side, pooled — the rig is not bit-exact between runs,
HOOPS-PLAY-AUDIT §1).

- `hoops.myStripHandOn` **1** (group "Hoops · defense"; `hoops/steals.ts` `MY_STRIP_HAND_ON`): **one rule for the strip, both ways.** My
  poke on a 1v1 / 3v3 handler must also pass the AI's own hand-on-the-ball test (`aiStripLands`: within `hoops.stripReachM` of the ball,
  his body not between my hand and a ball in his far hand, the ball off the palm), and a body bump opens my 0.4 s strip window only when
  HE ran into ME (the AI's bump strip already opened only when I ran into him). The exposure read (when the ball is in play) is
  unchanged. 1v1, steal rule alone (the other two on): steals a rival possession 0.92 → 0.58, steals a poke 0.34 → 0.11, the rival's
  shots a minute 0.86 → 2.14 (made 0 → 4), the score margin a minute 14 → 6.7. 3v3: steals a rival possession 0.82 → 0.61, steals on
  the read or the bump 10 → 1, the rivals' shots a minute 0.24 → 0.72 (the kinetic drive-by steal and parry-vault are not covered: 10 of
  the 11 steals left). **Flag:** reach-in fouls a poke 0.28 → 0.37 (1v1), 0.13 → 0.24 (3v3) — a poke that misses while running into him
  is whistled, as before; more pokes miss now. Feel-check: 1v1 PRO on defence,
  reach at his dribble from the side he holds it and from his far side.
- `hoops.rivalChaseBoardOn` **1** (group "Hoops · flow and pace"; `hoops/boardChase.ts` `RIVAL_CHASE_BOARD_ON`): **the 1v1 rival goes and
  gets a loose ball** — 3v3's rule (`DefenderBrain.chaseBall`, the chase outranks the seal) on his brain, on your miss and on his. Before:
  he held his box-out seal while the ball rolled away (or crashed at a walk after his own miss), and the mode's 4 s stall guard teleported
  both players to the check. 1v1, all three off → on: boards that stalled 5 of 11 → 0 of 8, miss → board median 3.3 → 0.8 s.
  Feel-check: 1v1, miss long off the rim and watch him run it down.
- `hoops.introPressPlaysOn` **1** (group "Hoops · flow and pace"; `court/mount/hoopsBroadcast.ts` `INTRO_PRESS_PLAYS_ON`): **the press
  that skips the opening intro starts play on the next frame.** Before, play waited out the camera's whole 0.35 s hand-over, so the
  first stick press of every 1v1 / 3v3 game moved you after 383 ms (later presses 33 ms). The camera is untouched: a test runs the real
  CameraDirector and its path is the same frame for frame with the switch on and off. Feel-check: start a 1v1 and push the stick the
  moment the crane shot appears.

## online-play, 2026-11-21 (owner: "Make sure the story and online play is finished"; the owner has not felt these yet)

Group "Online play". All NEW numbers, chosen on this lane (`docs/ONLINE-FINISH-PLAN.md`); none changes an existing tuned
number. The panel's session gate keeps overrides OFF in online and party runs (`lib/feel-panel/sessionGate.ts`), so in a
real online game these are what ships; each is the record of the number and the switch back.

| Knob | Default | Restores the old behaviour at | What it does |
|---|---|---|---|
| `net.mirrorOn` | 1 | 0 | One shared game (one page runs it, the others draw it). 0: each page runs its own game, the old one-seat wiring. |
| `net.renderDelayMs` | 0 (adaptive) | — | How far behind the newest world another page draws. 0 = two ticks + 1.2 × jitter, 66–250 ms. |
| `net.poseHz` | 15 | — | Body pose updates a second (roots and the ball always 30). |
| `net.possessionSwap` | 1 | — | 1v1: the page whose player has the ball runs the game. 0: the host runs every possession. |
| `net.karateTogether` | 0 | 1 | "Start together" offers Karate co-op (not shared yet: two fights). |

## improve-hoops-2, 2026-11-22 (docs/IMPROVE-10-PHASE-AUDIT.md lane B; NEW switches, no shipped number moved)

### Phase 3: the hoops loads (group "Hoops · phone budget"; all three shipped **0**, the owner's switch)

Where the time went (a CPU profile of the whole load on the phone tier, `scripts/probes/improve-hoops/loadprof.mjs`, and the new
`[FEL-LOAD]` stage marks, `lib/babylon/core/loadMarks.ts`): building each body's ~217 moves by IK at spawn — 24 s of the 1v1 load's 45 s
before the shader pre-warm, 40 s of the 3v3's 61 s, 17 s of 3-Point's 35 s — including two people on the boardwalk rail who only ever
stand and cheer. Asset downloads and the glTF parse were small; the pre-warm (owner, 2026-10-16) was left as it is.

- `perf.poseClipFast` (`anim/poseClip.ts` `POSE_CLIP_FAST`): when an arm or a leg is solved, only that limb's joints are recomputed (and
  meshes hung on the rig wait for the end of each move). The moves come out **bit for bit the same** (`anim/poseClip.fast.test.ts`, every
  clip on the kit body and a roster body). Half the build time.
- `perf.onlookerClipsOnly` (`visual/onlookerClips.ts` `ONLOOKER_CLIPS_ONLY`): an onlooker builds only the clips its idle and cheer can
  resolve to (7 instead of ~217). It plays the same clip, key for key, in six modes (`visual/onlookerClips.test.ts`).
- `perf.poseClipShare` (`anim/poseClip.ts` `POSE_CLIP_SHARE`): a body whose rig is identical to one already built copies its solved keys.
  Measured to do almost nothing in hoops (every roster athlete is a different rig); kept for crowds of one body file. Leave it 0.

Measured (the gameplay-clean rig page, phone tier 390 × 844, DPR 3, CPU ×4, SwiftShader; 3 runs a side, interleaved, one gate hold; median):

| | today (0) | on (1) | |
|---|---|---|---|
| 1v1 READY | 53.1 s | 38.2 s | −28 % (the plan's bar is −30 %: missed by 2 points) |
| 3v3 READY | 77.0 s | 44.3 s | −42 % |
| 3-Point READY | 39.4 s | 29.1 s | −26 % |
| tennis (control) | 23.1 s | 22.0 s | within 5 % |
| pre-warm starts, 1v1 / 3v3 | 41.6 / 64.1 s | 26.2 / 32.4 s | −37 % / −49 % |
| worst frame in the first 4 s of play, 1v1 / 3v3 / 3-Point | 4.1 / 4.3 / 2.8 s | 4.1 / 4.9 / 7.3 s | ranges overlap (3-Point off: 2.4–9.4) |

Shipped OFF because the plan's bar is "READY down ≥ 30 % in 1v1 and 3v3, the first-4-s worst frame not worse": 3v3 clears it, 1v1 misses
by 2 points and the worst-frame reads are too noisy on this rig to call. *Recommend:* turn `perf.poseClipFast` and `perf.onlookerClipsOnly`
on (nothing you see or feel changes; the bodies just build faster), after a phone check of the load with the PERF readout.

### Phase 4: hoops rules, one way in both modes (group "Hoops · rules")

Measured on the hoops-gap rig (`scripts/probes/improve-hoops/phase4-set.sh`: the real 1v1, the rig's bot at both ends, 50 s of play,
seeds 7, 11, 23, 31 and 47 a side; `makebeat.mjs`, `hoops-play/flow.mjs`, `hoops-play/events.mjs` read the logs).

- `hoops.makeBeatHoldsShot` **1** (`hoops/oneRule.ts` `MAKE_BEAT_HOLDS_SHOT`): **no shot starts in the 0.7 s after your 1v1 make** (the
  ball is yours under the rim until the check-up, and a shot there went up and could not count). A press then waits for the check.
  Shots started inside the make beat: **10 of 15 makes → 0 of 13**. My shots 34 → 23 and makes 19 → 13 over the five runs are those
  ghosts gone (each was a logged gather and release); the rival's shots 16 → 13, steals and fouls within the seeds' spread.
  Feel-check: score in 1v1 and mash Square straight after.
- `hoops.rivalChaseAroundBody` **0** (`hoops/boardChase.ts` `RIVAL_CHASE_AROUND_BODY`): when a body stands in the 1v1 rival's line to a
  loose ball and he makes no ground for 0.5 s (`CHASE_STALL_SEC`, new), he steps round it (a waypoint 1.6 m off its shoulder, held up to
  1 s; all new numbers). It stepped round 6 times in the five ON runs; boards that stalled to the 4 s guard 3 of 16 → 2 of 21. Shipped OFF
  because the bar was 0: the stalls left were not this case (the rival 8–11 m from the ball, the same frame with the switch off).
- `hoops.driveByHandOn` **0** (`hoops/steals.ts` `DRIVE_BY_HAND_ON`): **your feel call.** 1 = the 3v3 drive-by steal (running past the
  driver with a poke) also needs the poke's hand on the ball (`aiStripLands`: the reach, his body not between, the ball off the floor);
  one that fails it is an ordinary poke.
- `hoops.spinShotCutsHalf` **0** (`hoops/oneRule.ts` `SPIN_SHOT_CUTS_HALF`): **your feel call.** 1 = one rule in 1v1 and 3v3 for a shot
  pressed during a spin: before its half the press waits for the half; from the half on the shot cuts the spin where the body faces
  (`SPIN_CUT_AT` 0.5, new). 0 = the press waits out the whole spin, as now.

### improve-hoops-2 phase 10, 2026-11-22: online 3v3, a friend plays his own offence (group "Online play")

- `net.remoteOffence` **0** (`lib/net/knobs.ts` `NET_REMOTE_OFFENCE`; shipped OFF, see the check below): in a shared 3v3, the body a friend plays (a seat in
  `lib/net/seats.ts`) takes its passes and shots from that friend's own buttons — his PASS throws to the team-mate his stick points at
  (or the one nearest the rim), his SQUARE goes up (at the rim a layup, a dunk with the turbo; out there the jumper), and on his team's
  ball he brings it up; off the ball his PASS calls for it. An empty or dropped seat is the AI, as before. Nothing on the wire changed:
  the whole intent already crossed netd, so it works on the netd production runs today (two humans) and on the new one. What is
  still the AI's: how his shot goes (his tier's release model — he chooses when, not how well). The panel's session gate keeps
  overrides off online, so the default is what plays; 0 = the AI brain decides his passes and shots, exactly as before.
  **The check** (`scripts/probes/improve-hoops/remote3v3.mjs`: two browser pages, one shared 3v3, a local netd): the remote human's body did
  get the ball (3 times in one run: "foe0 (a remote human) has the ball"), but no press from the rig's keyboard reached either page's game —
  not the guest's passes (17 presses counted on its input bus) and not even the host's own shots (87) — so the check could not show the
  pass and the shot, and it is called inconclusive, not passed. Two pages loading at once also dropped the guest from netd for a while (its
  heartbeat stops during a 3v3 load on this rig); it rejoined. Turn it on after the owner's two-phone test (ONLINE-FINISH-PLAN §7).

## improve-screens, 2026-11-22 (owner: "Do a 10 phase pass improving the areas that need it most"; docs/IMPROVE-10-PHASE-AUDIT.md phases 1, 2, 6)

Group "Screens · phone". NEW switches, each **1 = on, 0 = today's screen exactly** (tests pin both ends). No existing tuned number moved.

| Knob | Default | Restores the old behaviour at | What it does |
|---|---|---|---|
| `ui.stageFitsHeader` | 1 | 0 | Phase 1. On a phone held upright the game's stage takes the screen its header really leaves (the header wraps to two or three rows there), so the bottom of the game and the move stick stay on the screen. 0: the hosts' `calc(100dvh - 3.25rem)` box, sized for a one-row header. Sideways, full screen and the stream view are untouched either way. (`lib/ui/stageFit.ts`) |
| `ui.touchTargets44` | 1 | 0 | Phase 6. On a touch screen the Venice first-visit hint takes the walk-up card's slot under the mini-map, clear of the deck's DASH and JUMP (it ran under them, and DASH covered its "Got it"); the dunk's MIX / MC / CC chips, the story dialogue's SKIP and its choices, and `/workout`'s two tick lines each get a tap box of at least 44 px, with the same look and the same words. 0: each screen as before. (`lib/ui/touchTargets.ts`) |
| `try.prefetchDunk` | **0** (ships off) | 0 | Phase 2. Measured on the rig (phone tier, a 10 s typing pause): birth date to TAP TO START 28.2 s median off, 24.7 s on (about 12 %, against the tennis control about 3 %), short of the plan's 25 % bar, and the early code load held the main thread 1.2-1.75 s while the visitor typed; so it ships off. On a real phone network the download half should matter more (not measured). While a first-time guest gives `/try`'s birth date, the dunk stage's code chunk and the first static files the dunk asks for are fetched into the browser cache (GETs of public files, no cookies, no body, no query: nothing about the visitor; the answer still gates every request that carries data). 0: nothing is requested before the answer, as before. `/try` is for signed-out visitors, so the panel never opens there: this is the shipped value, changed by a commit. (`lib/try/prefetchDunk.ts`) |

## depth-screens, 2026-11-25 (owner: "Let's do a 10 phase pass improving how things look. Adding depth, detail." … "Meaning visually."; docs/DEPTH-PASS-AUDIT.md lane S, phases 9 and 10)

Group "Screens · phone". NEW knobs with three steps each, **0 = today's screen exactly** (tests pin every step). Not play pages, so
the panel cannot change them: the shipped value, changed by a commit. No existing tuned number moved. Measured on the rig with one
production build per step, served side by side and taken in turn (`scripts/probes/depth-screens/screens.mts`, `run-hold.sh`).

| Knob | Default | Restores the old behaviour at | What it does |
|---|---|---|---|
| `ui.menuDepthV1` | **2** (owner 2026-12-01, round 2, "Play list: picture behind the list": "Turn it on"; was 1, the measured flip, its own commit after the lane landed with every knob off) | 0 | Phase 9. **1:** each game row on the Play shelf carries its venue's picture under its icon, washed in the mode's colour (19 of the 34 rows: the venue pictures the page's own venue strip shows, and the hero's picture for Flight Night; the other 15 keep the tinted tile and are on the owner's art list), and the rows sit on the shipped raised surface (`--fel-elev-1`, `--fel-highlight`, `--fel-shadow-lift`). Only an open family draws its pictures. Phone tier (390 × 844, DPR 3, CPU 4×), 3 runs a side, sides taken in turn: /play first paint median 1368 ms at 0 against 1024 ms at 1 (the home page control 524 against 588 ms in the same runs: the noise is larger than any change); layout shift 0.0008 on both; a touch fling's frames p95 16.8 ms on both, frames over 50 ms 2-6 at 0 and 4-7 at 1 of ~430. **2 (ships off, the owner's look call):** and the tab's hero picture carries on behind the list (/play, Train, Profile), dimmed and blurred, drifting slower than the scroll on a scroll timeline (still under reduced motion; not drawn under reduced transparency or the Performance graphics choice; drawn after mount, so it costs nothing at first paint): measured as clean as 1 (first paint median 1104 ms, frames p95 16.8 ms). (`lib/ui/depthScreens.ts`, `components/shell/{play-shelf,tab-page,menu-backdrop}.tsx`, `app/theme.css`) |
| `ui.cardDepthV1` | **2** (owner 2026-12-01, round 2: "Turn it on (after a speed check)"; was 0, shipped off; the speed check is in the owner-calls-2 section) | 0 | Phase 10. **1:** the start card's picture (the same drawn venue art) becomes its own layer with a vignette over it, so the title and panels sit above the place; the matchup and controls panels lifted with the shipped tokens (`--fel-highlight`, `--fel-shadow-pop`); the picture drifts slowly (a 22 s push-in and pan) only once READY is up, never while the game loads, and is still under reduced motion. The place loading card (Venice, the Coast, the arena) gets the same layers, held still. The results card's panel is lit from above (a faint sheen and the top highlight) with a deeper drop. Phone tier, 3 runs a side, time to READY: 1v1 median 51.0 s at 0 against 49.4 s at 1, tennis 22.4 against 21.9 s; layout shift unchanged (1v1 ~0.007, tennis ~0.02 on both). A first build that drifted the picture during the load cost tennis 27 % of its time to READY (22.2 to 28.3 s, 3 of 3 runs): hence still until READY. **Ships off:** clean, but at phone size the change is subtle on the loading cards and close to invisible on the results card (the panel fills the screen). **2 (the owner's look call):** the start card's picture is the venue's photograph where the repo ships one (`public/venues`: Venice for the hoops at Venice and the Venice place card, the tennis court, the skatepark, the slope, the surf break, the links, the ballpark, the stadium, the dojo); the clear visual gain of the phase. Not timed (a 100-180 KB picture loads during the game's load). (`lib/ui/depthScreens.ts`, `components/games/{boot-splash,place-loading-card}.tsx`, `components/games/end-screen/end-screen.tsx`, `app/theme.css`) |
| `ui.courtHeaderName` | 1 | 0 | Handed over by lane V (2026-12-01). The hoops game header said "Venice Beach Court" on every court; Ones, Threes, Flight Night, Prove It and Downtown are built on the court picked (`?location=` or the remembered pick), and the header now names it (Venice still reads "Venice Beach Court"; every other mode prints its loader's venue as before). Read after mount, so the first paint is unchanged. Measured on one production build (`screens.mts --job=header`): 40 of 40 headers right across the five courts on 1v1, Blossom on 3-Point and tennis as the control, at 390 × 844, 1280 × 720 and the phone tier, 2 runs each (a third was cut by the hold's time limit); layout shift on Canopy, Blossom and Rooftop the same as on Venice, where the text does not change (phone 0.005-0.011, desktop 0.018-0.021). (`lib/ui/courtHeader.ts`, `components/games/game-shell.tsx`) |

## look-screens, 2026-11-24 (owner: "Let's do a pass where we improve how things look."; docs/LOOK-PASS-AUDIT.md lane A, phases A1–A3)

Group "Screens · phone". NEW switches, each **1 = on, 0 = today's screen exactly** unless the row says it ships off (tests pin both ends).
No existing tuned number moved.

| Knob | Default | Restores the old behaviour at | What it does |
|---|---|---|---|
| `ui.compactGameHeader` | 1 | 0 | Phase A1. On a phone held upright (≤ 640 px wide, portrait) the game header is one row: back · title · pause (61 px; it wrapped to three rows, 165 px on a 390 × 844 phone). BODY, the PRQ line, the graphics choice and full screen are drawn in the stage's "⋯" menu instead (the same controls), and the PRQ line there reads "PRQ · Not measured yet" instead of the "PRQ — · NOT MEASURED" badge. CSS hides the header's tools from the first paint, so the header never shifts. Sideways, desktop, full screen and the stream view are unchanged. 0: the wrapping header and today's menu exactly. (`lib/ui/compactHeader.ts`) |
| `ui.hudZonesUpright` | 1 | 0 | Phase A2. One HUD layout for the hoops on a phone held upright, so the lines are not drawn on the players or across the rim. The call, the MC's line (at most two lines: the whole line is on the caption bus) and the shot meter hang under the top score row instead of growing up from the touch deck (where the high camera stands the players); in 1v1 and 3v3 the ghost d-pad is gone (those modes read no d-pad: its place in the column is kept, so the stick and TURBO do not move); in 1v1 the hint is drawn in that place, in the deck's own band, which its high camera keeps the players above (3v3's camera does not: measured, a player walked into the band, so its hint hangs under the score with the other lines); the Dunk's bottom column and its judges' column share one flow under its score row; the Dunk's field board, its prop / specials / signature chips and the MIX / MC / CC switches (every hoops host) move into the stage's "⋯" menu (needs `ui.compactGameHeader` 1: with no menu they stay where they were). Sideways, desktop and a TV are unchanged. 0: the upright HUD exactly as before. (`lib/ui/hudZones.ts`) |
| `ui.deckFadeOverBody` | **1** (ships off) | 1 | Phase A2. Below 1, the upright touch deck's action cluster (the diamond and TURBO) is drawn at this opacity (never below 0.35), so a player standing behind the buttons shows through. Nothing in the screens lane's files says where a body is on screen, so the fade is constant, not only "while a body is behind it": a look call for the owner, shipped at 1. (`lib/ui/hudZones.ts`) |
| `ui.placeLoadingCard` | 1 | 0 | Phase A3 (a). Venice, the Coast and the Physics Arena loaded on a black screen with one line of small text for 9-19 s on the rig. Now the boot splash's look: the procedural venue art that ships (no file, no request), the place's own page title, "FINAL EVOLUTION", the stage's loading line word for word, and a bar. The shared /play layout draws it from the first paint until the place's harness leaves its loading phase (or steps aside for the stage's error line), so no place's own file changes. The story is not veiled (its loading is its READY card: lane C's C2), but its words are in `PLACE_CARDS` for that lane. 0: the black screen, as before. (`lib/ui/placeLoading.ts`, `components/games/place-loading-card.tsx`) |
| `ui.firstRunCard` | **0** (ships off) | 0 | Phase A3 (b). `/try`'s birth-date step on the sign-up card (the glow, the panel, the owner's crest: same words, same rule). A look change, and on the phone tier (390 × 844, DPR 3, CPU 4×) `/try`'s first contentful paint was 296 / 296 / 524 ms before and 304 / 368 / 864 ms with the card (median +24 %, best +3 %; the bar is 10 %; the untouched pages moved as much from run to run). The A/B pictures are the owner's call. Not a play page: the panel's overrides never reach it, so this is the shipped value, changed by a commit. (`lib/ui/firstRun.ts`) |
| `ui.compactAppHeader` | 1 | 0 | Phase A3 (f). The app's top rail draws the PRQ ring only once it has a number (it was an empty ring and a dash for every unmeasured player; it arrives on the cluster's left, on the cluster's own row, so nothing moves). The wallet stays on its own row on a phone: on the wordmark's row its count-up could wrap the row mid-load (`tests/every-screen/phase2.test.tsx` pins that; not changed here). `/play`'s six doors are a two-column grid on a phone (they wrapped in ragged rows); 640 px and wider unchanged. The shipped value, changed by a commit. (`lib/ui/firstRun.ts`, `components/shell/compact-doors.tsx`) |
| `ui.cardOverlapFixes` | 1 | 0 | Phase A3 (c, d, e, home). The home hero on a phone held sideways at the phone's display size with less top room, so PLAY NOW is on the first screen (it was at y 597 of a 390 px screen; now 298); the sign-in carousel's chosen-card glow given room below the rail (it was cut flat), taken back with a negative margin. Before play on an upright phone the "USB controller? Plug it in…" line was drawn on the loading and READY card's venue line (Dunk, 3-Point): there it is in the stage's "⋯" menu (the same words; needs the menu, `ui.compactGameHeader` 1, and the zones, `ui.hudZonesUpright` 1); the "connected" line after a join, sideways and desktop are unchanged. The results card's title wraps balanced (CSS `text-wrap: balance`), so "SHOOTOUT COMPLETE · 6 PTS VS / 19" no longer leaves "19" alone. 0: both as before. (`lib/ui/firstRun.ts`) |
| `ui.oneStartCard` | 1 | 0 | Quality plan Q6. At 1 a mode's start card is its title in the mode's own colour and one start button in the one cyan; the controls table and every picker fold under one "Settings" button (the owner's word, 2026-12-26; it said "Options"). **On since the owner's "Yes, switch it on" (decision card, 2026-12-26)**; it shipped 0 before. Sideways on a phone, Settings sits under START in the left column and the pickers fold with it (they did not before the switch: `app/game-surface.css` forced them on). Pictures looked at: seven modes, Settings closed and opened, at 390×844, 844×390 and 1440×900. |

## physics-arena, 2026-11-23 (owner: "Make there be a live physics play arena for the sport modes.- all the modes can be played physics based. And POV-"; docs/PHYSICS-ARENA-PLAN.md; the owner has not felt these yet)

Groups "Physics arena" and "Physics arena · POV". All NEW (`lib/babylon/arena/arenaConfig.ts`), read only by the arena
(`/play/arena`, `PhysicsArenaMode`); no shipped mode reads any of them and no existing tuned number moved. The three switches ship
ON because the arena is a new place the owner asked for; each restores today at 0.

| Knob | Default | 0 restores | What it does |
|---|---|---|---|
| `arena.on` | 1 | no Physics Arena chip on Play | The chip on Play. The page still answers its address. |
| `arena.physicsHoops` | 1 | the arena's hoops opens the shipped 1v1 | The arena's basketball on real physics. |
| `cam.pov` | 1 | SELECT / C is the director's own toggle | The camera button in the arena switches to your own eyes. |
| `arena.stepHz` | 120 Hz | — | Fixed physics steps a second (at most 4 a frame). |
| `arena.floorBounce` | 0.78 | — | A 1.80 m drop comes back to 1.34 m (the rule book's 1.20–1.40; physics-arena-tests A). |
| `arena.rimBounce` | 0.55 | — | Off the iron. |
| `arena.boardBounce` | 0.62 | — | Off the glass. |
| `arena.jumpVy` | 3.1 m/s | — | The jump shot's take-off: 0.49 m up, 0.32 s to the top (the release that flies true). |
| `arena.shotArcDeg` | 52° | — | The arc the hand throws at. |
| `arena.backspinRps` | 2.2 | — | Backspin on a jump shot. |
| `arena.bodyCarry` | 0.3 | 0 = timing never matters | The timing: the share of the body's rise or fall at the release the ball keeps. Chosen by the headless sweep (0.2 / 0.3 / 0.4 → good 63 / 63 / 65 %, bad 23 / 13 / 3 % at a 0.07 scatter): 0.3 keeps a slightly-off release alive. |
| `arena.runCompensate` | 0.85 | — | The drift of a moving shot the hand cancels. |
| `arena.releaseNoise` | 0.05 m/s | — | The hand's tremor (0.04 / 0.055 / 0.07 → good 83 / 68 / 63 % in the sweep). |
| `arena.aimAssist` | 0.8 | — | POV only: the share of a look off the ring the shot forgives. |
| `arena.dunks` | 1 | 0 = jump shots only (slice 1) | Phase 4: a run at the ring with the ball is a dunk (the hand jams it down through; the iron decides), a close shot a soft layup (66°). |
| `arena.dunkJumpVy` | 4.3 m/s | — | The dunk's take-off: 0.94 m up, so the hand gets the ball over the ring. |
| `arena.physicsHands` | **1 (ON)** | 0 = capsules and the impulse poke (shipped until 2026-12-01) | **ON: owner 2026-12-01, "Turn on, then add arms".** Owner 2026-11-24: "hands first, behind their own knob, OFF until measured". On: two kinematic hand bodies a player (7 cm, 12 m/s on a swipe, 5 m/s otherwise) moved to where the hands are (the dribble, the set point, a contest held high, a reach); a block or a poke is a contact. Not measured on the phone rig yet. |
| `arena.physicsArms` | **2 (the ball only; owner 2026-12-01, round 2: "Ball-only arms (2)"; was 0)** | 0 = the hands alone (as before) | Owner 2026-12-01: physics hands "Turn on, then add arms" (lane arena-calls). Each hand is joined to its shoulder by an upper arm (0.34 m, r 5.5 cm) and a forearm (0.38 m, r 4.5 cm): kinematic capsules laid every step on the chain from the shoulder (1.55 m up, 0.2 m out, turning with the facing) to the physics hand, the elbow by two-bone IK (`arena/armChain.ts`); no meshes. Needs `arena.physicsHands`; the hoops 1v1 and 3v3. **1** = the arms meet the ball and the other bodies (an arm meeting is the pair's contact for the referee, never a knockdown); **2** = the ball only. Measured (`scripts/probes/arena-calls/arms-rates.ts`, 8 seeds x 4 min, per 100 possessions, the 1v1 with the suite's scripted player): 0 → 1 → 2: steals 9.6 → 8.0 → 6.8, blocks 1.1 → 3.2 → 4.7, fouls 9.6 → 18.6 → 10.5 (blocking fouls 2 → 49 → 5), knockdowns 1.6 → 8.5 → 0.8; the 3v3's steals 5.0 → 24.8 → 6.7. **OFF**: setting 1 pushes the fouls and the steals far off (the arms shove the bodies they meet); setting 2 keeps them where they were and adds blocks by contact — the owner's feel test. Node physics a frame (3v3): 0.18 → 0.23–0.27 ms. |
| `arena.knockdowns` | **1 (ON)** | 0 = bodies only push (shipped until 2026-12-01) | **ON: owner 2026-12-01, fouls and knockdowns "Both on".** Owner 2026-11-24: "Bodies can be knocked over … behind knobs, and the shipping bar applies". On: a body met at `arena.knockMps` or more (72% of it in the air) is down for `arena.downSec`: the borrowed knockdown, floor and get-up clips over its capsule (the capsule stays upright: no ragdoll), the ball comes out of its hands, it takes no part until it is up. No new bodies (the phone cost is the contact read only). |
| `arena.fouls` | **1 (ON)** | 0 = no whistle (shipped until 2026-12-01) | **ON: owner 2026-12-01, "Both on".** The same answer. On: foul-speed contact is called by the shared referee (`core/Ref.ts`, at `ContactSystem` FOUL_CLOSING_SPEED 4.2 m/s): the handler's charge into a set defender, a defender's blocking foul on the handler (no call off the ball), a shooting foul (the attempt plays out: a make counts as an and-one, a miss is the shooter's ball), a loose-ball foul at the reckless 5.25 m/s. No free throws: a foul is the ball at the check. |
| `arena.looseBallFair` | **1 (ON)** | 0 = a loose-ball foul on the closing speed alone (as before) | Lane arena-calls phase 4 (the coordinator 2026-12-01: "make loose-ball contact fairer"). With fouls on, a loose-ball foul now needs the runner's OWN speed at the foul speed (`ContactSystem` 4.2 m/s) AND either a SET player gone through (moving under 1 m/s) or a player hit from behind (moving away from him at over 0.5 m/s); two players both going at the ball is a scramble. Before, the closing speed alone decided it, so a jog at a loose ball (the stick's full 4.4 m/s) into a body coming the other way at 1 m/s was whistled: the shipped 3v3's scripted player drew 395 loose-ball fouls in 32 minutes. Measured (`arms-rates.ts`, 8 seeds x 4 min, everything on, per 100 possessions): 3v3 fouls 80.1 → 4.4, 1v1 9.7 → 3.1 (the hands-off level on the old rule: 11.7 / 11.3; on the new rule 7.8 / 4.5); charges, blocking fouls and shooting fouls still called. |
| `arena.floorGather` | **1 (ON)** | 0 = the catch as before (a ball rolling on the floor is nobody's) | Lane arena-calls phase 4, a bug fix (the coordinator 2026-12-01). A loose ball rolling or bouncing low (its centre at most 0.3 m over the feet's floor) within 0.55 m of a body's feet is his, as at the chest (both are the old catch's own numbers; the one who just lost it waits the poke's 0.35 s). Before, the catch needed the ball 0.3 m up or within 0.62 m of the chest, so a rolling ball was nobody's and the play chased it out of bounds. The hoops 1v1 and 3v3 (the 3-point contest has no loose ball: each ball comes off a rack). All-AI 3v3, 3 minutes: 0 → 17 shots, 36 → 8 out of bounds. |
| `arena.knockMps` | 5.0 m/s | — | How fast the body running in must be going (along the contact) to put the other down: a sprint (6.0) does, a jog (4.4) does not, even two jogs head-on. |
| `arena.downSec` | 1.3 s | — | Out of the play after a knockdown, the 0.45 s get-up included. |
| `arena.soccer` | **1** | 0 = no Soccer tab (the arena as before; `/play/soccer` is never touched) | Plan §9: soccer 1v1 in the arena's cage, first to 3 (`SOCCER_GAME_TO`; owner 2026-12-01 "First to 3", was 5), on real ball physics: the shipped `SoccerBall` drag and Magnus curl as Havok forces, posts and bar as capsules, the net a drag volume, a swept goal-line sensor; touches for the dribble, a foot-first tackle, hold-and-release strikes whose contact quality is the ball's distance from the foot. |
| `arena.setV1` | **1 (ON)** | 0 = the court alone (the look before 2026-12-01 exactly: `arenaCourt` mounts nothing) | **ON: owner 2026-12-01, "Turn it on".** Look pass (LOOK-PASS-AUDIT finding 12, "a court in a void"): the shipped streetball cage (`court/streetballDressing.ts`: posts and rail, four lamp poles, benches; the wire and graffiti walls on desktop) round the arena court and a matte apron to the horizon; the 3-point contest gets the apron only (its racks stand at the fence line). No new art. OFF: it turns the arena's own lab-court look into the 3v3's streetball yard, an art-direction call for the owner (A/B sheets in the lane report). Cost on the phone profile: +9 / +5 / +1 draws (1v1 / 3v3 / contest), no new textures. |
| `arena.horizonV1` | **3 (the links; owner 2026-12-01, round 2: "Links (cliffs and palms)"; was 0)** | 0 = nothing past the walls (today's look exactly: no ring, no floor) | Depth pass phase 7 (DEPTH-PASS-AUDIT finding 5, lane depth-world): the horizon band of a shipped baked backdrop photo (`public/backdrops/baked`: 1 `stadium.jpg`, 2 `ocean.jpg` the coast and its far city, 3 `links.jpg`) stood on a ring 120 m out (`arena/arenaHorizon.ts`), its top faded into the sky the harness already draws, and an unlit floor in the photo's own foot colour from the court to the ring's foot (none when `arena.setV1` / `arena.soccerApron` lay their own apron). Both take the mood's aerial haze (`scene/Atmosphere.ts`, ~15 % at the ring). All four sports. No new art. OFF: which picture stands behind the arena is the owner's call (A/B sheets in the lane report). Cost: 2 draws, one 1024 × 256 texture, one 63–140 kB jpg. Measured (lane report; the esbuild page, `?perf=off`, seed 7, upright phone, 3 runs a side): meshes +2, textures +6 (with `arena.materialsV1`); time to playing 11.5 / 17.8 / 19.2 → 12.1 / 18.3 / 20.2 s on the 1v1, 8.7 / 12.4 / 12.7 → 10.0 / 15.5 / 14.2 s on the 3-point (the jpg and the floor's grain are painted at load: +0.5 to +3 s, not inside the 10 % load bar on every mode). The phone tier's frame p95 with it ON: **not measured** (the OFF side: arena 62 / 84 ms against tennis 79 / 99 ms in the same holds). |
| `arena.materialsV1` | **1 (owner 2026-12-01, round 2: "Turn it on"; was 0)** | 0 = the pale slab board with the wire square, the pale translucent net panels, the flat pitch and court (today exactly) | Depth pass phase 7: the backboard as see-through glass (alpha 0.16 against the slab's 0.42, both faces) with a painted border and shooter's square (one merged mesh, 2 in lines), the soccer goals' nets as a cord lattice (NetKit's painted-grid pattern in white, 12 cm cells, one material for both goals), the pitch with the shipped grass detail map (`groundTextures` 'pitch' preset) and the court with the light hard-court grain. No new art. |
| `arena.soccer3v3` | **0 (OFF)** | 0 = the Soccer tab plays the 1v1 (slice 1, exactly) | Plan §9 slice 2: the Soccer tab plays 3v3 with keepers (`PhysicsArenaSoccer3v3Mode.ts`): three outfielders and a keeper a side, first to 3 (`SOCCER_GAME_TO`; owner 2026-12-01 "First to 3", was 5). A keeper is a body and two gloved physics hands (13 cm); a save is the contact (where the ball goes is where the glove sends it); he reads a shot after the tier's reaction with the tier's misread, and his dive accelerates (½·a·τ², a = 10 m/s²) within 0.9 m of his chest; a slow ball at his hands is held and thrown out. A (J) passes to the team-mate the stick points at, Y (I) calls for the ball, L1 (Q) switches player; the control follows the ball when your side loses it. Its games are not posted yet (its XP is a later step). OFF: the owner's feel test first (the AI match's goal rate and the keeper), and its phone cost (the arena's heaviest mode: plan §9 slice 2). |
| `arena.soccerApron` | **1 (ON)** | 0 = the pitch alone (the dark floor ends a few metres past the boards) | **ON: owner 2026-12-01, "Turn it on" (the palette call was the owner's).** Plan §9 slice 2: a matte, unfogged floor (320 m square, the arena look pass's apron colour) under the soccer pitch to the horizon, so the boards do not stand on the edge of a void. No new art. OFF: in landscape it fills the void past the boards, but upright and sideways it lays a dark slab over the low sunset up to a hard horizon line, a palette call for the owner (A/B pictures in plan §9 and the lane report). Cost: +1 draw, +1 mesh, inside the noise. |
| `arena.bodyLod` | **0 (OFF)** | 0 = every body inked and casting, as before | Plan §9 slice 2 (phone tier only): a soccer 3v3 body more than 14 m from the camera draws no ink contour, and only the player's man, the 3 bodies nearest the ball and the bodies within 14 m of the camera cast the sun's shadow (every body keeps its contact shadow); no render list is touched (no body merge dissolves, no shadow-cache re-bake). Draws 201 → 131. OFF: on the phone rig it does not move the frame (the 3v3's frame is its skinned vertices, not its draws); a real device may differ. |
| `arena.teamRings` | **1 (ON)** | 0 = no rings, as before | **ON: owner 2026-12-01, "Turn it on".** Plan §9 slice 2: a ring in the side's colour (teal yours, red theirs) under every body in the soccer and hoops 3v3s; one thin-instanced mesh a side, 2 draws, unlit, no shadow. The kits cannot say whose side a body is on (an NPC's tint only seeds its roster body). Readable in the pictures; its render cost is inside one page's drift, but the phone rig's p50 read +1 to +4 ms with it in 4 of 4 alternations: not clean, so OFF, recommended ON for the owner. |
| `arena.xpOn` | 1 | 0 = a practice court (nothing posted) | Owner 2026-11-24: the arena counts for XP and progress. On: each finished game starts and finishes a server run (`arenaHoops` / `arenaThrees` / `arenaThreePoint`); the server rebuilds the score from the game's play log (`lib/sessions/arenaScore.ts`) and pays XP, season XP, mastery and PRQ, no Lab Credits, coins or shards. Its default is the server's own switch (`ARENA_XP_ON`), ON after the end-to-end test against a throwaway Postgres. A playtest run (`?playtest=1`, where overrides apply) and an agent run post unpaid. |
| `cam.povEyeM` | 1.72 m | — | The eye when no head bone is found. |
| `cam.povFovDeg` | 82° | — | Across the screen; the vertical follows the screen's shape (50–90°). |
| `cam.povBobM` | 0 | — | Head-bob, OFF by default. |
| `cam.povLookDegS` | 150°/s | — | The right stick's turn speed in POV. |

**assumption:** the bounds are safe, not tuned. Feel-check: `/play/arena?playtest=1`, shoot from the elbow and let go at the top
of the jump, then early and late; press C (or the POV button) and shoot from your own eyes.

## improve-world, 2026-11-22 (the 10-phase pass, lane C: the story and the zones; docs/IMPROVE-10-PHASE-AUDIT.md phases 5, 7, 9)

All NEW switches and numbers, chosen on this lane; none moves an existing tuned number. Each switch's 0 restores the behaviour before
this pass exactly (a test pins both ends).

- `story.sfxOn` 1 (group "Story · flow"; `lib/babylon/adventure/audio/storySfx.ts` `STORY_SFX_ON`, phase 5): the story's sound effects,
  driven by the host's own events: your footsteps, jump, landing, strike swing, homing dash; the rail's clank, grind hiss, switch,
  trick and hop-off; every hit by its outcome (hit, block, parry, guard break, dodge); a foe going down; a monster's and the boss's
  wind-up; spells pitched by element; the partner's steps, spells, revive and fusion; a camp's drum, the boss's sting and phase change,
  a cleared camp or boss, a chapter's end, a gate's warp, a soft tick on each new line of a scene; birds and a gust over the wind bed.
  SoundKit's synths plus three sounds made in code (`lib/babylon/audio/natureSfx.ts`: a bird, a gull, a wave); no new files. Mute and
  volume apply. New [TUNE] numbers in the file: `STEP` (0.8 m a step; ground 1.25 pitch / 0.11 volume), `HEAR` (full within 6 m,
  nothing past 60 m), `GRIND_EVERY` 0.12 s, `AMBIENT` (a bird every 3–9 s, a gust every 10–20 s). 0 = the wind bed and the spoken
  lines only, as before. Measured (lane C rig, phone tier, 3 runs a side interleaved, the Venice hub as control): sound starts in 8 s of
  the opening scene 0 / 0 / 0 → 8 / 11 / 7, in 8 s of play in control 0 / 0 / 0 → 5 / 27 / 7; load and frame times inside the control's
  spread. Ships ON. Feel-check: play the rail run and the first camp with the sound up.
- `coast.oceanBed` 1 (group "Coast · zone"; `lib/adventure/coast/zoneSound.ts` `COAST_OCEAN_BED`, phase 5): the zone asks for the
  ocean bed in its load (as Venice does), so the harness no longer starts its stadium crowd on the first press; with it, a wave on the
  nearest shore every 3.5–6.5 s (louder within 10 m, nothing past 90 m), a gull every 6–14 s, and footsteps by surface (sand: Venice's
  sand step; the dock's and bridge's boards 1.45 / 0.15; the shallows a splash). 0 = no bed asked for: the stadium crowd, as before.
  Measured (same runs): the bed built 900 Hz (the stadium crowd) in 3 of 3 → 500 Hz (the ocean) in 3 of 3; Venice unchanged (500 Hz both
  sides). Ships ON.
- `story.worldDressed` **0** (group "Story · flow"; `lib/babylon/adventure/world/dress.ts` `STORY_WORLD_DRESSED`, phase 7, NEW, **ships
  OFF**): Chapter 1's hub and World 1 dressed, view only (no piece's collision, size or place changes): the shipped procedural ground
  textures on the tops (grass in World 1, paving in the hub) in world metres, stone on the cliffs, blocks and walls, a lip band on every
  edge, coping caps on the blocks, posts under the rails, and the shipped Kenney nature kit (grass, bushes, small rocks along the lanes;
  trees only in the wide places' outer margins) kept clear of spawns, gates, camps, rails and the run-wall (a test holds every prop to
  it), loaded after the first played second. New [TUNE] numbers: `CLEAR` (prop margins), `POST_EVERY` 6 m, `DRESS_ANISO` 1, the tiles
  (grass 4 m, paving 6 m, stone 5 m). Measured (lane C rig, phone tier, 3 runs a side, twice): load hub +1 % / +10 %, World 1 +8 % /
  +18 %; World 1's frame p95 in play 250 → 317 ms, and after the cut (filtering 8 → 1, frozen matte materials, props without shadow
  lookups) 150 → 217 ms in 2 of 3 runs. No measured win, so it ships at 0 (the plain colours, exactly as before). Feel-check: set it to 1
  and play the rail run on a real phone with the PERF readout; the look is the owner's call.
- `venue.camClearView` **1** (group "Coast · zone"; `lib/babylon/adventure/host/camera.ts` `VENUE_CAM_CLEAR_VIEW`, phase 9, NEW, ships
  ON): after the shared director places the eye (CameraDirector itself is not edited), the Coast and the story keep it out of solids:
  a big solid (the boat, a house, the market wall, the boat sign, a story block or the run-wall) between the chest and the eye, or
  holding it, brings the eye in along its own line to just short of it, never nearer than 1.2 m (`CAM_CLEAR`: room 0.3 m, NEW); a thin
  prop (a palm, a rock, a tree) only when the eye is inside it. No distance, height, lag or FOV changes; the director eases back out as
  after its own occlusion pull. Measured (lane C rig, phone tier, the Coast walk to the boat and back with a look-stick sweep, 3 runs a
  side): the eye inside the Boat to Venice sign's box 5 / 11 / 11 samples → 0 / 0 / 0 (the clear view stepped in 8–10 times a walk);
  frame p95 1.5–1.9 s against 1.8–2.0 s; desktop and World 1's run-wall: 0 inside on both sides. FrameGuard's recentre fired during the
  rig's forced look-stick spin on both sides (2 of 3 off, 1 of 3 on), never on arrival. 0 = the camera passes through, as before.

## hoops-gap, 2026-11-23 (owner: "close the gap and pass them"; docs/HOOPS-GAP-PLAN.md; the owner has not felt these yet)

NEW switches, each **1 = on, 0 = today's game exactly** (tests pin both ends). No existing tuned number moved.

- `hoops.aiShotIqOn` **0** (group "Hoops · rival offense"; `hoops/teamOffense3v3.ts` `AI_SHOT_IQ_ON`, with its new numbers
  `SWING_OPEN_M` 1.5 m, `STEPBACK_SEC` 0.38 s, `STEPBACK_MPS` 3.2 m/s, `SMOTHER_M` 1.6 m, `STEPBACK_RANGE_EXTRA_M` 1.0 m, `HELP_FACE_M`
  1.4 m): **the 3v3 rivals' shot IQ.** Held in front, their handler swings it to a team-mate whose man must close out on him before he
  pulls up into the defender; with nobody to swing to he steps back once for room, then pulls up; at the rim with a body in his face he
  kicks it to the open man (drive and kick). Before: 80 % of their shots were pull-ups held in front, every one contested 0.5 or more.
  Headless (rival-sim 3v3, PRO, a defender who sees the ball 220 ms late, three seeds × 300 possessions): points a shot 0.627 → 0.666,
  points a possession 0.507 → 0.530, passes a possession 0.28 → 0.44, catch-and-shoots 70 → 149. Feel-check: 3v3 PRO on defence — do
  they move the ball and find the open man, and are they harder to stop?
- `hoops.pnrCoverageOn` **0** (group "Hoops · defense"; `hoops/pnrCoverage.ts` `PNR_COVERAGE_ON`, wired in `core/BasketballCore.ts`
  DefenderBrain and `hoops/teamDefense.ts`; new numbers `PNR_OVER_MAX_M` 7.5 m, `PNR_SCREEN_M` 1.4 m, `PNR_SCREEN_BALL_M` 2.8 m,
  `PNR_PLANTED_MPS` 0.6 m/s, `PNR_SHOW_SEC` 0.6 s, `PNR_SHOW_M` 1.1 m, `PNR_TAG_RIM_M` 5 m, `PNR_ROLL_MPS` 1.5 m/s, `PNR_TAG_FREE_M` 1.6 m,
  `PNR_BEATEN_M` 1.9 m, `PNR_UNDER_LEVER` 0.45, `PNR_DROP_LEVER` 0.45, `PNR_TAG_LEVER` 0.35, `PNR_SPOT_DEAD_M` 0.4 m): **the AI's
  pick-and-roll coverage** (3v3 only; a 1v1 brain has no screens). The man on the ball plays the screen — over the top on a handler inside
  7.5 m of the rim, under past it (he used to run into the screener: the navigate read skipped any body near the ball); the screener's
  man shows into the handler's corner (over) or drops (under); the low man tags a free roll man; the team defence switches only when the
  screened man is beaten (it switched whenever the geometry allowed). Headless (`scripts/probes/hoops-close/pnr-sim.mts`, three AI
  defenders against the 3v3 team offence, PRO, seeds 7 / 11 / 23 × 300): points a pick-and-roll possession 0.597 / 0.604 / 0.579 →
  0.655 / 0.635 / 0.592 — **the defence gets a little worse, not better** (today's switch-on-every-screen keeps a man in front); the
  roll man got an open look 0 % both ways (the screener pops nearly every time: the low man at the rim keeps his roll lane shut). OFF for the owner to
  feel. Feel-check: 3v3 PRO, call a screen and come off it at the arc.
- `hoops.screenerRollOn` **0** (group "Hoops · rival offense"; `hoops/screenerRoll.ts` `SCREENER_ROLL_ON`, wired in `core/BasketballCore.ts`
  TeammateBrain and `hoops/teamOffense3v3.ts`; new numbers `ROLL_NEAR_M` 2.5 m, `ROLL_NEAR_LANE_M` 1.1 m, `ROLL_MAN_AHEAD_M` 0.3 m,
  `SLIP_MIN_SEC` 0.25 s): **a real roll man.** The screener rolls (or slips early) when his own man has stepped up to the ball or nobody
  stands on the first 2.5 m of his line to the rim — before, only when no defender was within 1.6 m of his whole line, so the low man at
  the rim kept him popping (one roll in 631 screens) — and the PRO and ELITE handler looks for the open roll man through the use and the
  attack. Headless (pnr-sim, PRO, seeds 7 / 11 / 23 × 300): the screener rolls on 25–30 % of pick-and-rolls (was 0–1 %); points a
  pick-and-roll possession against today's defence 0.593 → 0.644; with `hoops.pnrCoverageOn` too, 0.576. The roll man's best
  separation inside 5 m was about 1.0 m (his man stays with him), so he was never open enough for the pass (0 catches). OFF.
- `hoops.rollScoreOn` **0** (group "Hoops · rival offense"; `hoops/screenerRoll.ts` `ROLL_SCORE_ON`; needs `hoops.screenerRollOn`; new
  numbers `GHOST_RANGE_M` 1.5 m, `ROLL_LEAD_OPEN_M` 1.6 m, `ROLL_PASS_MPS` 14 m/s (the chest pass's speed, for the lead), `ROLL_CATCH_RIM_M`
  3 m): **the roll man scores** — the early slip, the ghost screen, the leading pass to where he will be, a catch at the rim goes up at
  once. pnr-sim with the game's reaction delay (`LENS=1`, PRO, three seeds): roll-man catches 0 → 8–13 % of pick-and-rolls, the offence
  0.659 → 0.680 points a possession; open looks for the roll man still 0 % (his man stays about 1.1 m off him). OFF.
- `hoops.pnrFightFullOn` **0** (group "Hoops · defense"; `hoops/pnrCoverage.ts` `PNR_FIGHT_FULL_ON`; needs `hoops.pnrCoverageOn`): fighting
  over a screen at full pace instead of `FIGHT_SLOW` 0.7 (the number itself unchanged). Measured no help: against the roll 0.715 → 0.732
  points a pick-and-roll possession. OFF. **Correction to `hoops.pnrCoverageOn` above:** with the game's reaction delay in the sim the
  coverage is worse than today's switch-every-screen against the roll too (0.693 → 0.715); keep it off.
  Round 3 (the same switch): the roll goes to the block with the most room (`ROLL_BLOCK_SIDE_M` 2.0 m either side of the rim,
  `ROLL_BLOCK_OUT_M` 1.2 m out) instead of straight down his line into the man guarding him; numbers in docs/HOOPS-GAP-PLAN.md §5.6.
- `hoops.steppingDefenceOn` **0** (group "Hoops · transitions"; `anim/basketballTree.ts` `STEPPING_DEFENCE_ON`, with `STEP_CLIPS`, the
  turn-and-run's `STEP_RETREAT_*` numbers: stride 4.0 m/s, travel 135°, the diagonal 100–160° off the chest, in above 2.6 m/s and out under
  2.2): **the owner's stepping-defence clips drop in by name** (HOOPS-GAP-PLAN §6b: `defend_slide_left_v2`, `defend_slide_right_v2`,
  `defend_slide_hard_left_v2`, `defend_slide_hard_right_v2`, `def_retreat_run_left`, `def_retreat_run_right`, each as `bball_mc_<name>` from
  the capture pipeline or `bball_<name>` authored). Each plays forward at the stride the list asks for; a clip the rig does not own plays
  today's clip exactly (slide bench with the knob on and no new clips: the same 4.5 / 10.4 / 2.7 / 5.6 cm). OFF until the clips exist.
- `hoops.contactVoiceOn` **0** (group "Hoops · sound"; `audio/hoopsSfx.ts` `CONTACT_VOICE_ON`, with `CONTACT_HAND_PITCH` 1.2,
  `CONTACT_HAND_GAIN` 1.0, `CONTACT_KNOCK_GAIN` 0.35, `CONTACT_BODY_GAIN` 0.9, `CONTACT_MIN_GAP_SEC` 0.06 s): **contacts sound like hands on
  the ball and bodies.** On the court (the hoops sample bank), an `impact` at a hand-on-ball pitch (strips, pokes, parries, blocks) plays the
  recorded palm slap over a short knock, a body contact the low thud, instead of the arcade boop; the call's volume is kept; two contacts
  within 60 ms are one; the mute silences it (tested). Levels in docs/HOOPS-GAP-PLAN.md §5.7. A feel item: OFF for the owner's ear.


## look-venues, 2026-11-24 (owner: "Let's do a pass where we improve how things look."; docs/LOOK-PASS-AUDIT.md phases B1-B3; the owner has not seen these yet)

NEW switches, each **0 = today's look exactly** (tests pin the off value). No existing tuned number moved. Each is read once, when a
game loads; each also has a one-load URL switch for an A/B on any device without the panel.

- `look.phoneAA` **0** (group "Look · venues"; `scene/QualityTier.ts` `PHONE_AA_DEFAULT`, applied in `scene/LightRig.ts`; URL `?aa=0|1|2`):
  **edge smoothing on phones** (phase B1). Today a phone draws with no anti-aliasing: FXAA runs only below 1.5 backing pixels per CSS
  pixel and every DPR-2/3 phone is above it, and multisampling is desktop-only. 1 = the FXAA pass at every density (the pass the phones
  already have, no new shader); 2 = 2x MSAA on the HDR pipeline's first target instead. Desktop and high are untouched (4x MSAA). The
  rig logs `[FEL-TIER] edges: msaa N, fxaa on|off` at every mount, so a console shows which one a load got. **Ships OFF (0) until the owner's phone check.** Measured (the
  every-screen rig, SwiftShader; scripts/probes/look-venues/, session scratch `look-venues/`): the pictures at full render scale
  (upright phone, DPR 2) are clearly cleaner with 1 — the sand's edge, the court lines, the lamp posts, the palm fronds and the
  players' outlines lose their stair-steps; the hard-step count in the crop falls 30 % (1v1), 57 % (3v3) and 25 % (Dunk), 3 runs a side, every
  FXAA run below every run of today's look, while the picture's detail falls only 2-12 %, so it smooths edges rather than blurring the frame. 2 also smooths geometry edges but not the
  court lines (they are texture) or the palm fronds (alpha-tested cut-outs), so 1 is the candidate. The phone tier (390x844, DPR 3,
  CPU 4x, guard on; tennis as the control): frame p95 medians of 3 runs, today -> FXAA: 1v1 789 -> 761 ms, Dunk 976 -> 957, Venice 956 -> 708, the
  story 652 -> 739 (tennis, the control, 820 ms, spread 82 ms): three places within the noise or faster, the story 87 ms slower,
  just outside the control's spread; the guard settled at the same level (L2) on both sides; READY within
  10 % everywhere (the story +7 % page, +9 % mode); texture memory +17 to +44 MB by the readout's estimate (FXAA adds a full-screen float target, because the image
  pass no longer draws straight to the screen; about half that on a phone, whose targets are half-float — an estimate; the readout also keeps counting the targets of
  each render scale the guard left behind, which look-world measured at about 20 MB in Venice, so part of the rise is one more stale
  target per scale). The rig
  cannot give a phone's frame rate, so the owner's check decides: open a hoops game with `?aa=1` and with `?aa=0` on the phone,
  read PERF's frame p95 after 10 s of play in each, and if they match, set `PHONE_AA_DEFAULT` to 1.
- `venue.courtDetailV2` **0** (group "Look · venues"; `visual/CourtSurface.ts` `COURT_DETAIL_V2`; URL `?lookon=courtdetail`): **the court's
  lines and the ground's grain hold into the distance** (phase B3, part 1). The court lines and the ground grain are texture, which no
  anti-aliasing pass reaches; on, the painted court (Babylon's default 4x anisotropic filtering) and the Venice set's concrete and sand
  (8x) are sampled at 16x (the GPU's cap binds). No new texture, no new pass, no colour change. **Ships OFF: no visible change on the rig.** Sideways phone (844x390, DPR 2,
  full render scale), 1v1 and the Dunk, 2 runs a side: the far court lines and the sand look the same; the edge numbers are flat (hard
  steps 1v1 208.8 -> 207.4, Dunk 423.2 -> 426.4; detail 1v1 3.67 -> 4.10, Dunk 9.17 -> 9.23). One perf round (tennis 744 ms): 1v1 996
  -> 692, Dunk 858 -> 922 ms, noise either way; texture MB unchanged (filtering adds no memory). SwiftShader's filtering may not show
  what a phone GPU's would: worth the owner's eye on a phone (`?lookon=courtdetail`), cheap to keep.
- `crowd.varietyV2` **0** (group "Look · venues"; `visual/crowd/crowdStands.ts` `CROWD_VARIETY_V2`, with `CROWD_HEIGHT_SPREAD` standing
  0.07, seated 0.025; URL `?lookon=crowdvariety`): **the crowd reads as different people** (phase B3, part 2), with the shipped bodies
  only: each fan and each card its own height (up to 7 % taller or shorter standing, 2.5 % seated, whose hips stay on the bench), each
  3D fan its own shade (0.84-1.08 of its body's colours, a slight warm or cool cast, through the thin instance's colour). The idle was
  already staggered per fan. Phones draw cards only, so there it changes heights only. Real variety (more bodies, arms that clap) is
  owner art. **Ships OFF (a crowd look is the owner's call), and not shown yet.** Desktop
  (1280x720), the Dunk and 3-Point, 1 run a side: at 3 s and 9 s into play the camera never faced the 3D stands, so the pictures hold
  only the set's silhouette cut-outs and the 3-Point onlookers, which this knob does not touch. No phone cost to measure on the 3D
  fans (phones draw cards only). Needs a picture with the stands in frame (a replay or a turned camera) before anyone judges it.
- `venue.iblEnvV1` (exists, **0**, unchanged): **found dead and wired** (phase B2). `mountVenueIBL` (`scene/venueQualityV1.ts`, 2026-11-03)
  was never called, so the knob and `?vq=ibl` did nothing; the light rig now mounts the environment through it (off runs exactly the
  procedural cube, tested). **The prefiltered files it names (`public/env/*.env`) are not in the repo on any branch**, so on is still
  the procedural cube until the owner adds them (art list). The audit's A/B of it (finding 15) compared two identical renders.

## look-world, 2026-11-24 (the look pass, phases C1–C4; docs/LOOK-PASS-AUDIT.md; owner: "Let's do a pass where we improve how things look.")

Measured on the esbuild rig `scripts/probes/look-world/look-rig.mts` (the real stage and zone through `runMode`), the phone tier for cost
(390 × 844, DPR 3, touch, CPU 4× slower; tennis the control in the same hold) and `?perf=off` for every picture. No existing tuned
number moved; every number below is NEW.

- `story.gradeV2` **0** (group "Story · flow"; `lib/babylon/adventure/world/grade.ts` `STORY_GRADE_V2`, **ships OFF: colour is the
  owner's**): why the story looked washed out. The shared post pipeline reads every material colour as linear light and gamma-encodes the
  frame (its image-processing pass has `fromLinearSpace` on, read on the rig); the story's surfaces hand in the sRGB hex, so the hub's dark
  slate floor (#334155) reaches the screen pale and, under the daylight sun (2.6), near white. 1 reads the story's own surfaces
  (`story_*`, `dress_*`) as sRGB, the dressing kit's palette in linear, and scales a textured tint so its painted map keeps its painted
  brightness (`tintScaleForMean`, read once from the canvas). The light, sky, fog and exposure are untouched. Pictures (look-world rig,
  `?perf=off`): on the plain blocks the palette as given is DARK (a navy hub, a near-black World 1) — the placeholder palette was picked
  through the lift; on the dressed world it reads as painted stone and grass. Exposure 0.95 and contrast 1.22 were tried on top and add
  nothing. Zero added work (colour values only).
- `story.worldDressed` (exists): made cheaper (`dress.ts`): nothing the dressing adds throws a shadow on a phone (the light rig classified
  each piece as a caster when it was created — the lips, caps and posts span a whole world, the props are thin instances); a desktop keeps
  the trees' shadows; the props are one thin-instance draw per model part PER WORLD so a world out of view is culled whole; the probe seam
  `?dresscut=notex,noprops,notrims` (read by the mode, never stored) attributes the cost. Phone tier, World 1 resumed at the rail run, 3
  runs a side: load 16.8 / 17.3 / 16.2 s → 17.3 / 17.1 / 16.9 s; frame p95 in play 667 / 567 / 483 → 600 / 567 / 617 ms; in free control
  267 / 217 / 350 → 250 / 367 / 283 ms (tennis, the control, 1,517 / 1,383 / 1,467 ms in the same hold) — the frame and the load are
  within noise. Real WebGL draws a frame (counted on the context, the median and the worst of the last 120 frames, `?perf=off`): the hub
  40 → 41 (worst 49 → 57), World 1 46 → 54 (worst 55 → 82), active meshes in World 1 24 → 52 — against the story's phone row
  (`mobileBudget.json` adventure-story: 64 draws, 23 active meshes). The pictures are plainly better (paving and stone in the hub, grass
  in World 1, `look-world-c1-*`), but World 1's worst frame is over the row's draws and its active meshes are over the row (today's are
  already 24 of 23). The phone tier with the speed guard on (2 runs a side) says the same: median draws 39 / 40 → 52 / 55, the worst
  frame 83 / 91 → 141 / 153 (today's worst is over the row too), active meshes 14 / 12 → 20 / 50. **So it stays at 0**, with the recommendation to switch it on: the owner's yes to raise the row (measured above), or a
  phone check with the PERF readout. (The world rig's `draws` number — `engine._drawCalls.current`, thousands in the story — is a
  counter nothing resets each frame there; the GL count above is the real one.)
- `story.titleCard` **1** (group "Story · flow"; `lib/babylon/adventure/story/titleCard.ts` `STORY_TITLE_CARD`, drawn by `components/adventure/StoryTitleCard.tsx`, ships ON): the READY screen
  as a title card (the route's name, where you are, the chapter's title large, START; the same control table one tap away under
  CONTROLS), and the partner picker's creatures as the silhouette of their in-game stand-in body (`CreatureSilhouette.tsx`: the capsule and
  head of `world/view.ts buildCreatureBody`, to scale, in the element's colour), not a dot. Same words; DOM only. 0 = the screens as before.
- `ui.closetSideways` **1** (group "Screens · phone"; `lib/ui/closetSideways.ts` `CLOSET_SIDEWAYS`, laid out by `components/closet/sideways.ts`, ships ON): on a short sideways
  screen (landscape, at most 520 px tall) the Studio walkthrough card sits at the top of the editor beside the stage, as on an upright
  phone, instead of over the 3D athlete. Tablets and desktops unchanged. 0 = as before.
- `coast.oceanSurface` **0** (group "Coast · zone"; `lib/adventure/coast/shoreFoam.ts` `COAST_OCEAN_SURFACE`, with `FOAM` step 2 m, peak
  0.08 m under the line, half-band 0.22 m, and `OCEAN_LOOK`'s haze #8FC3CF fading 150 → 255 m): the sea plane borrows the surf break's
  ocean shading (`OceanSurface.ts oceanShade`: the chop and the distance fade; the sun's glitter on a desktop only), takes its own colour
  #1C6F88 as a linear albedo (it was being lifted to bright cyan), and a foam line breathes where the water meets the sand (one mesh over
  the shallows, alpha 0.55–0.9). No vertex displacement: SEA_Y, wading and the turn-back are unchanged. 0 = the flat sheet. Phone tier,
  3 runs a side: frame p95 950 / 1,433 / 950 → 817 / 650 / 1,017 ms; load 23.8 / 19.9 / 19.3 → 20.7 / 22.7 / 22.2 s (inside today's own
  spread); real draws a frame 81 / 84 / 84 → 85 / 80 / 80 (row 164); textures unchanged. Within noise, but the water's colour is a look
  call: **ships OFF** with its sheet for the owner.
- `venue.veniceGroundV2` **0** (group "Coast · zone"; `lib/adventure/venice/groundV2.ts` `VENICE_GROUND_V2`, with `GROUND_V2` one vertex
  every 4 m, 8–64 cells a side): the Venice park slab and the sand as a grid whose vertex colour carries slow worn patches and damp drifts
  over the tiled map, so the repeat breaks up. **No texture added** (texture memory re-measured first, below); the same draws. 0 = the flat
  planes. Phone tier, 3 runs a side: frame p95 1,000 / 1,283 / 967 → 1,117 / 1,000 / 950 ms; load 22.2 / 20.3 / 21.5 → 19.8 / 21.7 / 20.1 s;
  real draws 47 / 47 / 46 → 50 / 47 / 47 (row 56). Within noise; the change on screen is slight and a look call: **ships OFF**.
- **Venice's texture memory, re-measured** (the plan's rule before adding anything there): the owner's PERF readout counts every loaded
  texture INCLUDING the post pipeline's render targets; `_perf-sweep.mts` / `mobileBudget.json` leave render targets out. Phone tier, one
  run: readout formula 145 MB = render targets 57 MB + textures 83 MB (sweep formula) — against the row's 88 MB. So the readout's 158 MB is
  not a budget breach; the row is close to its ceiling and nothing that adds a texture should go into Venice. Seen in the same list: the
  render targets of three render scales (780 × 1688, 663 × 1434, 585 × 1266) are all still loaded after the speed guard stepped down —
  about 20 MB of stale targets (lane B's area: the engine's post pipeline).

## Hoops · passing (hoops-calls, owner 2026-12-01: "Hold = lob, double-tap = bounce — Yes, build it")

`lib/babylon/hoops/passVariants.ts`, wired into the 3v3 hero's pass (`ThreeVThreeMode.ts`). One button on every device: the touch
deck's PASS, the J key and the pad's A all reach `LocalInputSource` as the same press and release, which now also reports the button
held (`passHeld`). **Shipped OFF** — two reasons, both the owner's call:

1. **A hold is already the pass fake** (owner, 2026-09-13; `PASS_FAKE_HOLD_MS` 180 ms). With the switch on the hold is the lob, so
   the mode does not sell the fake. (In play the fake is rarely reached today: the press throws the pass on its own frame, so a hold
   has nothing left to fake with.)
2. **A plain tap waits.** A press cannot be told from the start of a hold or of a double tap when it lands, and today the ball leaves
   on the press frame (there is no wind-up to hide the read in). With the switch on a plain tap is thrown when the double-tap window
   closes: measured 195 ms after the press at 60 Hz (the 170 ms window plus the frame that sees the press), or at the release if the
   tap was held longer. Off: 0 ms, as before.

- `hoops.passVariantsOn` **1** (owner 2026-12-01, round 2: "Try it, shorter double-tap (120 ms)"; he accepts that the hold is the lob, not the pass fake; was 0): 1 = a tap is today's pass (the auto pick, unchanged), a hold throws a lob, a second press inside the window
  throws a bounce pass. 0 = every press is today's pass on its own frame, exactly as before.
- `hoops.passLobHoldMs` 200 ms: held this long = the lob, thrown at that moment (not on the release). Longer than a tap.
- `hoops.passDoubleTapMs` **120 ms** (owner 2026-12-01, round 2; was 170) (press to press): a second press this soon = the bounce; **every plain tap waits this long** (at 120: thrown 145 ms after the press at 60 Hz in the probe, against 195 ms at 170).
- `hoops.lobPassSpeedMps` 8 m/s (chest 14, the alley-oop lob 9) and `hoops.lobPassApexM` 2.0 m: the lob tops out near 3.2 m, over a
  standing man's reach (2.4 m), and takes 0.77 s over 6 m (chest 0.43 s). A hold to a man cutting at the rim is today's alley-oop.
- `hoops.lobCatchFrom01` 0.7 and `hoops.lobCatchPickM` 1.1 m: from 70 % of its flight the lob is coming down to the catcher, and a man
  within 1.1 m of the ball takes it (the chest pass's man must be within 0.8 m). Over the hands in the middle: nobody takes it there.
- `hoops.bouncePassSpeedMps` 10 m/s (the auto bounce's speed) and `hoops.bouncePickM` 0.45 m: the chosen bounce goes under a high hand;
  only a man right on its line takes it. The auto bounce and the alley-oop keep today's rule (never picked).

Measured (`scripts/probes/hoops-calls/pass-variants.mts`, the real slot, reader and flight; a 6 m pass):

| Defender | chest | lob | bounce |
|---|---|---|---|
| nobody near | caught, 0.43 s | caught, 0.77 s, top 3.17 m | caught, 0.62 s, floor at 0.05 m |
| in the lane, 0.6 m off the line | **picked** | caught (over him) | caught (under him) |
| right on the line, 0.2 m off | **picked** | caught | **picked** |
| 1 m off the receiver, beside him | caught | **picked at the catch** | caught |

Not built: the AI's passes stay as today (chest swings and the auto pick); a remote human's passes online (`net.remoteOffence`) are
press edges only and stay today's pass. 1v1 has no pass.

## owner-calls, 2026-12-01 (the owner's answers to the 50 open calls; docs/OWNER-DECISIONS.md 2026-12-01)

The owner turned these switches on. Each shipped constant changed in its `source` file and the catalogue's `def` with it; **this table
overrides the "ships OFF" / "**0**" wording in the entries above for these knobs.** Each knob's other end still restores the old
behaviour exactly (the tests set it and check).

| Knob | Was | Now | Note |
|---|---|---|---|
| `look.phoneAA` | 0 | **1** | FXAA at every phone screen density (`?aa=0` still turns it off for one load) |
| `coast.oceanSurface` | 0 | **1** | |
| `story.worldDressed` | 0 | **1** | the story's phone row raised with it (below) |
| `story.gradeV2` | 0 | **1** | |
| `kit.layerGap` | 0 | **0.006** m | 6 mm; it missed the 10.1a bar by noise-level margins (KIT-FIT-PLAN §14) |
| `look.bodyFormLight` | 0 | **0.3** | against the coordinator's recommendation (keep off): the owner's call |
| `look.phoneSkySoft` | 0 | **1** | |
| `venue.courtDetailV2` | 0 | **1** | |
| `crowd.varietyV2` | 0 | **1** | |
| `hoops.threeVThreeCam` | 0 | **1** | |
| `ui.firstRunCard` | 0 | **1** | its first-paint cost on the rig was over the 10 % bar (median 24 %) |
| `ui.deckFadeOverBody` | 1 | **0.5** | against the recommendation (keep off). `assumption:` 0.5, the opacity LOOK-PASS-AUDIT A2 named |
| `try.prefetchDunk` | 0 | **1** | the measured cut was about 12 % |
| `perf.poseClipFast`, `perf.onlookerClipsOnly` | 0 | **1** | |
| `hoops.aiShotIqOn` | 0 | **1** | |
| `hoops.screenerRollOn`, `hoops.rollScoreOn` | 0 | **1** | |
| `hoops.pnrCoverageOn` | 0 | **1** | against the recommendation (keep off) |
| `hoops.contactVoiceOn` | 0 | **1** | |
| `hoops.driveByHandOn`, `hoops.spinShotCutsHalf` | 0 | **1** | |
| `net.remoteOffence` | 0 | **1** | **turned on untested by the owner's choice: the two-phone check has still not been done** |
| `venue.propFootprints`, `venue.locationGroundV1` | 0 | **1** | flipped once PR #726 landed |

Not flipped here: `arena.teamRings`, `arena.physicsHands`, `arena.fouls`, `arena.knockdowns`, `arena.setV1`, `arena.soccerApron` (their
constants are in `lib/babylon/arena/arenaConfig.ts`, another lane's file while it runs: they follow when it lands); `arena.xpOn` (the
client knob is already 1; paying is the server's `ARENA_XP_ENABLED`, an environment value on the deployed server); `arena.soccer3v3`
stays 0 (lighter models first).

**The story's phone row, raised (owner: "raise the budget").** `lib/babylon/config/mobileBudget.json` `adventure-story`: draws 64 → **86**,
active meshes 23 → **52** (measured and budget alike, no headroom on top: the smallest raise that fits). Draws: the dressed World 1 worst
frame on the merged release, 86 in all three runs of the follow-up below (look-world's 2026-11-24 run read 82). Meshes: look-world's 52, the
highest dressed reading on record (this lane's runs read 11–28). Texture MB, bodies and particles unchanged (World 1's texture memory
22 → 25 MB on the sweep's formula).

**What it costs, measured** (`scripts/probes/owner-calls/cost-rig.mts`, phone tier: 390 × 844, DPR 3, touch, CPU 4×, `?perf=off`;
tennis, the control, in the same hold). SwiftShader draws on a shared CPU, so frame times are a comparison, not a phone's.
**The first holds' frame p95 numbers are withdrawn:** at the full DPR-3 backing a frame took 0.1–4 s, so an 8 s window held only 2–12
frames and its "p95" was the slowest of a handful. The follow-up cuts the backing 4× after load (`RASTER=4`, as `_perf-sweep.mts` does:
the same draws), and a window then holds 88–101 frames.
- **Story, World 1, dressed vs undressed** (story.worldDressed 1 / 0, every other switch as shipped; 3 runs; merged release `42cd21eb`):
  frame time in play p50 / p95 ms a frame 83 / 183, 83 / 183, 67 / 150 → 83 / 167, 83 / 183, 83 / 183 (no measurable cost); in free
  control p95 133 / 150 / 150 → 167 / 133 / 167; load 15.1 / 15.1 / 14.6 → 15.8 / 15.9 / 17.1 s (about +0.8 s, +5 %); real draws a frame
  median 37–38 → 48–51, worst 50 → 86. Tennis alongside (not touched by the switch: the noise band): p50 117–133 ms, p95 267–400 ms.
- **Every flipped switch old vs new, story and tennis** (the first hold, full backing): load within noise both places; tennis's draws worst
  97 → 98 and its GPU memory readout 82 → 92 MB (the phone FXAA pass and its target).
- **3v3** (a second hold, the same profile; tennis again the control): load 86.9 / 88.4 / 83.7 → **60.0 / 63.1 / 61.5 s (about 29 %
  faster: the two load switches)**. Real draws a frame,
  median 125 / 125 / 123 → **187 / 183 / 183 (about +48 %)**, worst 194 / 172 / 171 → 242 / 243 / 242; active meshes 54–63 → 72–74.
  **Bisected** (the follow-up hold on the merged release `42cd21eb`, `RASTER=4`): with `_perf-sweep.mts`, the probe the row was measured with
  (worst frame's draws, upright / sideways): every switch at its old value 195 / 247; every switch as shipped but `hoops.threeVThreeCam` 0
  196 / 226; everything as shipped 231 / 253. The camera adds about 30 draws at the worst frame; the other switches add none measurable.
  The cost rig, once a side: camera 0 median 172 / worst 214 real draws, camera 1 198 / 242. **The 3v3 is over its row** (`threevthree`:
  measured 173, budget 208) by 45 draws (253, +22 %) as shipped — but it was already over with every switch at its old value (247), so the
  rest is the release's own growth since the row was measured (2026-10-14). JS work a frame did not rise (p50 81 / 92 → 75 / 78 ms on the
  sweep's clock). Far under the phone ceiling (600). Tennis on the same sweep: 103 / 116, inside its row (138). A finding for the
  owner's call: re-measure the row, or trim; nothing is changed here.
- **Physics Arena 3v3, with the owner's arena picks on through the panel** (set, fouls, knockdowns, team rings, physics hands; not yet
  shipped, see above): load 51.8 / 53.5 / 58.0 → 39.2 / 39.4 / 45.8 s (faster); draws median 106 → 114, worst 127 → 139 (frame time
  withdrawn, as above).

## sanctuary, 2026-11-25 (owner: "Let's improve the sanctuary to feel like the chao gardens and improve the whole partner customizable monster partner experience"; docs/SANCTUARY-PLAN.md; the owner has not felt these yet)

Group **Sanctuary**. The partner's home garden, `/play/sanctuary` (unlisted). All new numbers; no shipped number is changed.

- `sanctuary.residentsOn` 1 (`lib/sanctuary/knobs.ts`): the two species you did not pick live in the garden as hatchlings. 0 = your
  partner (and the Coast creatures you met) only.
- `sanctuary.noticeM` 7 m (`lib/sanctuary/life.ts`): a creature this near notices you ("!"); one that likes you runs over and hops,
  a shy one watches ("?"). Your partner always greets you when you arrive.
- `sanctuary.careOn` 1: the care card (pet, play, feed), fruit on the trees, and mood, fullness and hearts saved as story flags in the
  Adventure save on this device. 0 = the garden of slice 1 (no care, no basket).
- `sanctuary.careR` 2.8 m: the card shows for the nearest creature within this distance.
- `sanctuary.fruitRegrowSec` 45 s: a picked fruit grows back on its tree (three a tree).
- `sanctuary.basketMax` 6: the most fruit you carry, all kinds together.

The care rules themselves are constants in `lib/sanctuary/care.ts` (a fruit fills 30 of 100 and the belly empties over 3 hours;
mood drifts back to 55 at 12 an hour; hearts only grow, one per 20 affinity, at most 12 affinity a day), tested as a set.

Slice 3, growth that shows (`lib/sanctuary/growth.ts`):

- `sanctuary.growthLookOn` 1: from stage 1 the partner's garden body shows the line its training leans to — War (strength, power):
  horns and mass; Swift (speed, agility): longer legs and ears, bigger wings; Sage (the rest): a glowing crest — and the card names
  it. The line is the Evolution Colosseum's own rule on what the partner has gained over its species' start. 0 = no marks.
- `sanctuary.careTrainOn` **1 (owner, 2026-12-01: "Turn it on"; was 0)**: care trains the partner through the Evolution Garden's own rules (red fruit combat,
  blue board, gold precision, play court, a pet rhythm at half), at most 7 training XP a day: stage 1 in about four days of care,
  stage 2 in about a week more. Each species takes to some of these only (a pup cares little for blue fruit).
- `sanctuary.careTrainScale` 1: one care action as a fraction of a full Garden session (the Adventure's per-hit scale is 0.1).
- `sanctuary.careBondOn` **1 (owner, 2026-12-01: "Turn it on"; was 0)**: each care action raises the bond by 0.5, at most 2 a day.
  Both are read once when the garden loads, so a change applies on the next visit; the day's counts live in the save
  (`sanctuary.t.partner`, `sanctuary.b.partner`), so reloading on the same day does not reset either cap.

Slice 4, make it yours (`lib/sanctuary/custom.ts`):

- `sanctuary.renameOn` 1: the partner card opens from your partner's care card (species, stage, line, bond, top three stats, days
  together); a new name goes through the picker's own name check. Tints and accessories: below.
- `sanctuary.tintOn` **1** and `sanctuary.accessoriesOn` **1** (owner, 2026-12-01: "Turn them on"; both were 0): the partner's
  chosen tint (four placeholders: `assumption:` placeholder palette until the owner picks colours) and accessory (scarf, bow, cap,
  bell on simple shapes), each opened by hearts only, chosen on the partner card (`lib/sanctuary/LookPicker.tsx`: two rows of five
  44 px buttons; a locked one shows the hearts it needs). Saved in `sanctuary.look`; worn at once.
- `sanctuary.doorsOn` **1** (NEW, owner 2026-12-01: "Add a door now"; `lib/sanctuary/door.ts`): Play's Sanctuary chip (beside
  Venice and the Physics Arena) and the partner picker's "CHOOSE AND MEET THEM AT THE SANCTUARY". 0 = no doors; the page stays
  reachable by its address, as before.
- `sanctuary.rebirthOn` **1** (NEW, owner 2026-12-01: "Yes, build it"; `lib/sanctuary/rebirth.ts`): the partner card offers a
  well-cared-for partner a fresh start as a baby (14 days at its last stage, 4 hearts, a happy mood, care on 4 of the last 14
  days); a warning that it is a baby in the story too, then "Yes, start over". It keeps its name, bond, hearts, moves and 35 % of
  its gains. Saved as `sanctuary.rebirth` (count, share kept), `sanctuary.last`, `sanctuary.days`. The alignment axis and the apex
  form are not built and stay unnamed. 0 = no rebirth, as before.

## depth-world, 2026-11-25 (the depth pass, phase 8: the Venice hub's middle distance and the zones' air; docs/DEPTH-PASS-AUDIT.md finding 9)

Group **Coast · zone**. Both NEW and OFF; nothing outside `/play/venice` and `/play/coast` reads them; no shipped number moved.
- `venue.hubMidgroundV1` **1** (owner 2026-12-02, round 3: hub planters "Turn it on"; was 0; measured in the owner-calls-3 section) (`lib/adventure/venice/midground.ts` `HUB_MIDGROUND_V1`, mounted by one line in `VeniceHubMode.load`): eight
  planter islands on the open concrete east of the courts (a Kenney planter with a short palm and a bush each side, in the colours the
  shipped Venice court set gives the kit), off every walk the hub routes (the corridors at x -46 / -6, the gap at z -69, the arrival
  spot; a test walks every probe route past them) and solid when the hub's solids are on, a soft footprint under each; two market tents
  on desktop and high. Each model is one thin-instanced draw. 0 = the open square, as before.
- `look.zoneHaze` **0.5** (owner 2026-12-01, round 2: "Half strength (0.5)"; was 0) (`lib/adventure/zoneHaze.ts` `ZONE_HAZE`, one line in each zone's `load`): the rig's own aerial haze
  (`scene/Atmosphere.ts`, read, never edited) thickened on these two zones, same colour: half gone at 110 m on the hub and 80 m on the
  Coast instead of 244 / 296 m, so the courts across the square and the island across the water sit back. 0..1 blends. A density
  only: no shader change, every tier. 0 = the mood's haze, as before.
- **Measured (lane report, 2026-11-25):** upright phone, the esbuild page, `?perf=off`, seed 7, 3 runs a side. Hub: meshes 168 → 173,
  textures 71 → 73 (the planter's colour map and the footprint); time to playing 11.8 / 14.9 / 22.6 → 10.4 / 16.3 / 16.8 s. Coast: no mesh
  or texture added; 9.6 / 15.9 / 16.0 → 9.2 / 14.7 / 16.4 s. At strength 1 the Coast's island fades most of the way into the sky (the lane
  suggests the owner try 0.5). The phone tier's frame p95 with them ON: **not measured** (the OFF side: hub 100 / 79 ms against tennis
  79 / 99 ms in the same holds).


## depth-sets, 2026-11-25 (owner: "Let's do a 10 phase pass improving how things look. Adding depth, detail." then "Meaning visually."; docs/DEPTH-PASS-AUDIT.md phases 5-6)

NEW switches, each **0 = today's look exactly** (tests pin the off value and the source lines each gates). No existing tuned number
moved; no camera, no light, no shadow-rig setting (lane L's) touched. Each is read once, when a game loads. Measured on the hoops-gap
static rig (`scripts/probes/depth-sets/sets-rig.mts`: the real modes through runMode, the same bundle with the knob off and on, seeded,
`?perf=off`; the phone check through `scripts/probes/hoops-gap/perf.mjs`, 390x844 DPR 3, touch, CPU 4x, tennis as the control).

- `venue.propFootprints` (group "Look · venues"; `nexus/veniceBoardwalk.ts` `PROP_FOOTPRINTS_ON`, drawn by `visual/GroundDecals.ts`
  `mountFootprints`, sized by `visual/venuePropSets.ts` `PROP_FOOTPRINTS`; URL `?lookon=footprints` / `?lookoff=footprints`): **the
  Venice hoops set stands on its ground** (phase 5, finding 2). A soft dark pool at the foot of every standing thing on the set — the
  lamp posts, flags, market tents (the shade under the canopy), the parked bus and sedan, every baked palm's trunk, the boardwalk row's
  shop fronts (the shade under their awnings) and stalls, the sign posts, both hoops' stanchions and the spec's kept lamps — sized
  from each model's measured base, every tier, ONE draw for all of them (thin instances), unlit black with the pool in its alpha, out of
  the shadow map. Kit bases are in VenueProps' frame, not the file's: a two-primitive glTF mesh loads as children of its node, so
  Kenney's racing kit's node offset (−0.35, −0.65) is dropped and a lamp post stands on its placement's origin (measured on the rig).
- `venue.veniceTrunkShadows` (group "Look · venues"; `nexus/veniceBoardwalk.ts` `VENICE_TRUNK_SHADOWS`): **desktop and high only**:
  every baked palm's trunk casts into the cascades, the far rows too (today: the hero palms whole, the near rows' trunks). Phones never
  (a pure test: `trunkShadowsFor('mobile', 1)` is false), so phone frames are identical.
- `venue.locationGroundV1` (group "Look · venues"; `nexus/courtLocations.ts` `LOCATION_GROUND_V1`, `dressLocationGround`; URL
  `?lookon=locground` / `?lookoff=locground`): **the other courts stand somewhere** (phase 6, finding 4). Blossom and Canopy: an open
  ground disc to the horizon (185 m) in the colour every other court's surround already takes (`SURROUND_KIND.court` #33383f, the
  shipped asphalt grain), turning to the location's own fog colour toward its rim. Blossom, Canopy and the rooftop: the court set in a
  concrete kerb a hand high (0.4 m wide, 8 cm over the court, the Venice apron's #B9AFA0) outside the painted court where no player
  reaches, with a soft dark band where court and ground meet it; the court's paint worn in its own colours (the shipped asphalt grain
  under it, sun-faded patches, rubber scuffs round the key, chips off the lines, hairline cracks — painted into the court's existing
  markings texture, no new texture); contact pools under the trees, the hoop's stanchion, Blossom's lamps and the rooftop's light posts.
  Venice and Orbit untouched.

## depth-light, 2026-11-25 (owner: "Let's do a 10 phase pass improving how things look. Adding depth, detail." / "Meaning visually."; docs/DEPTH-PASS-AUDIT.md lane L, phases 1–4; the owner has not seen these yet)

NEW switches, group "Look · light and shadow", each **0 = today's look exactly** (tests pin every off value:
`lib/babylon/scene/depthLight.test.ts`, `bodyFill.test.ts`, `contactShadow.test.ts`, `phoneCasters.test.ts`, `knobs.test.ts`). No existing
tuned number moved (moods.ts, the per-mood KICKER, the cascade bias, the phone blur and darkness are untouched). Each is read once, when a
game loads, and each also takes a one-load URL value, `?look.<name>=<value>` (e.g. `?look.phoneFeetPool=0.6`), so the owner can A/B on a
phone without the panel (`scene/QualityTier.ts` `urlLook`). Pictures and readouts: session scratch `depth-light/`; probes
`scripts/probes/depth-light/` (a static esbuild rig of the real modes for exploration: `explore.sh` + `look.mts`; the production rig:
`hold.sh` + `light-walk.mts`, the audit's walk with `--q=` and a phone-perf mode).

**Phase 1 — players stand on the court on a phone.**
**ON since 2026-12-01: `look.discOverCourt` 1 and `look.phoneFeetPool` 0.6** (they passed DEPTH-PASS-AUDIT §4; both still go back to
today's look at 0). Pictures, the production build (every-screen rig, upright phone, `?perf=off`, same moment): scratch
`depth-light/depth-light-p1-1v1-before-after.jpg` and `depth-light-p1-dunk-before-after.jpg` (the star gone, both players in a pool);
3 runs a side on the static rig: `x1/crop-p1.jpg`, `x5/`. Phone cost (390x844 DPR 3, CPU 4x, `scripts/probes/hoops-gap/perf.mjs` through
`depth-light/perf-hold.sh`, 3 runs a side + tennis): 1v1 frame p95 105.6 -> 101.3 ms (medians; runs 135.7/105.6/103.0 -> 101.3/116.8/98.9;
tennis 57.5/38.3/48.1, a 19 ms spread), time to first play frame 47.7 -> 50.5 s (+6 %), draws 87 -> 87 and meshes 54 -> 54 (the pool is
the same one instanced draw). The production PERF readout (1 round) agreed on draws and was too noisy on software GL to read frame time.
The production build was OOM-killed three times on the shared box before cpu-run's slots were held for it (see LANES.md).

- `look.discOverCourt` **1** (`visual/contactShadow.ts` `DISC_OVER_COURT`; every tier): the contact disc drawn with a polygon offset
  (`DISC_Z_OFFSET` -2, as the ground decals do). **What the "four-pointed star" under the shoes really is:** the Venice street court is
  painted on a plane at y 0.02 (`nexus/veniceBoardwalk.ts` `mountStreetCourt`) and the contact disc lies at the floor + 0.02 — the same
  plane. Its 24 fan triangles fight the court for depth and the losers leave dark wedges radiating from the feet. It is on the high tier too
  (no phone shadow map there), so the audit's assumption (the phone map's ESM) was wrong. With the switch on the wedges are gone on the
  phone and the high tier alike (scratch `depth-light/x0/crop-feet.jpg`, `x1/crop-high-star.jpg`, `x1/crop-p1.jpg`).
- `look.phoneFeetPool` **0.6** (`visual/contactShadow.ts` `PHONE_FEET_POOL`; phones only, the one pooled disc draw): the disc becomes a
  soft dark pool — the value is its centre darkness (today's disc is 0.38 with a (1 - r)^1.5 falloff that averages to a few percent and does
  not read on a bright court); a flatter core (`POOL_PROFILE` 1.6), stretched along the sun's ground direction by how low the sun is (up to
  `POOL_MAX_STRETCH` 1.8) and leaning away from it (`POOL_LEAN` 0.18). Fades with height as before. Desktop and high keep their disc per
  body. Explored at 0.5, 0.6, 0.7 (scratch `x1/crop-p1.jpg`): 0.5 already grounds both players; 0.7 is a heavy pool; 0.6 is the candidate.
- `look.phoneShadowFit` **0** (`scene/phoneCasters.ts` `PHONE_SHADOW_FIT`, metres) and `look.phoneShadowDepth` **0**
  (`PHONE_SHADOW_DEPTH`): the phone's 512 map spent on the play area (casters past N metres stop casting, still receive) and given its
  casters' own depth range instead of the camera's 10 km. Explored at 18 m (+ depth): **no visible change** at play distance once the disc
  is fixed (the star was never the map). Built, tested, left OFF; not proposed.

**Phase 2 — bodies with a light side and a dark side.** `look.bodyFormLight` **0** (`scene/bodyFill.ts` `BODY_FORM_LIGHT`; every tier):
the players (skinned meshes only) leave the scene's hemisphere for their own copy at this share of it, their PBR materials' image light
(`environmentIntensity`) takes the same share (an existing uniform: no new material, no recompile; restored on dispose), and the rim light
grows ×(1 + 0.8 × how much of the bodies' backs the camera sees) (`KickerLight.ts` `KICKER_BACK_GAIN`). Measured first with the hemisphere
alone: it barely moves a body (the image light is most of the fill). The three-way A/B, today / 0.6 / 0.3 (scratch
`x4/crop-body-dunk.jpg`, `x4/crop-body-1v1.jpg`): 0.6 is a slight change; 0.3 gives a visible lit side and shaded side on the rival and
a deeper neck and arms on the Dunk hero, and it also reads darker overall — **skin included**. Different, not plainly better, and close to
mood: **the owner's call; ships OFF.**

**Phase 3 — reflections of the real place.** `look.venueProbeTiers` **0** (`scene/QualityTier.ts` `VENUE_PROBE_TIERS`: 0 high only as
today, 1 + desktop, 2 + phones at 128 px) and `look.glossyCourtOnes` **0** (`scene/GlossyFloor.ts` `GLOSSY_COURT_ONES`: the Dunk's court
mirror for 1v1 and 3v3, desktop/high, the painted plane first and the venue ground as before for a wooden-court place). Explored on the
desktop 1v1 (scratch `x3/`): the mirror mounts (160 meshes, ×0.4) but at the play camera's distance it is not visible in the frames, and
the capture's change is not visible either. **Ships OFF**; the phone capture (load cost) was not measured.

**Phase 4.** `look.phoneSkySoft` **0** (`scene/SkyDome.ts` `PHONE_SKY_SOFT`; phones): the desktop sky's soften and horizon haze, with the
clouds compiled out of the phone's shader (`FEL_SKY_CLOUDS`), no sun disc or glow, and a narrower blur (`PHONE_SKY_BLUR` 0.4: at the
desktop's width it erased the Dunk sunset's own cloud streaks — scratch `x2/crop-sky-dunk.jpg`). With the narrow blur (scratch
`x4/crop-sky-dunk3.jpg`, `x4/crop-sky-blossom3.jpg`): the Dunk's sky is as today, Blossom's smeared sky is smoother. A modest gain in one
place: **ships OFF, the owner's call.** `look.desktopPcss` **0** (`scene/LightRig.ts` `DESKTOP_PCSS`, the contact-hardening light-size ratio;
desktop/high cascades only, pinned to the cascade generator by test): explored at 0.05 and 0.10 (scratch `x3/crop-pcss.jpg`): no visible
difference at the desktop play distance. **Ships OFF.**

### lane/venice-arrival (2026-12-01): a jump on the spot no longer pulls the camera into the player

Owner, 2026-12-01: arriving at Venice "loses the player on arrival", still on the live site. Standing still, every arrival frames the
player (`scripts/probes/venice-arrival/arrive.mts`, phone 390 × 844 DPR 3, CPU 4×: 12 arrivals upright and sideways, 0 frames off
screen; the live site, cold / back from Court 1 / back from the boat: 0 FrameGuard lines). A **jump on the spot** is what loses them:
the follow camera took its bearing from the player's whole speed and flattened it afterwards, so a jump straight up had no direction,
its seat went straight above the player, the eye eased in and the pitch cap pulled it down to the chest. The improve-audit's two phone
runs logged exactly that (FrameGuard: the eye 0.03 m and 0.69 m from the chest, the player mid-jump at the spawn).

- `camera.flatFollowBearing` **1** (group "Camera · follow"; `core/CameraDirector.ts` `CAM_FLAT_FOLLOW_BEARING`): the bearing comes
  from the ground speed. A ground speed over `FOLLOW_VEL_MIN` (0.8 m/s, unchanged) takes exactly the bearing it took before; below
  it the camera keeps the bearing it has (what `holdAir` already does in the air for 1v1 and 3v3). No distance,
  height, lag, pitch or FOV changes. 0 = as before. **Ships ON** (a bug fix; nothing changes where the bug does not occur:
  `core/CameraDirector.standingJump.test.ts` checks a running jump and a walk are identical to the old camera).
  Measured, the cold arrival with three standing jumps, 3 runs a side (`ACT=jump`): the eye's closest approach to the chest
  0.10 / 0.41 / 0.41 m → 7.62 / 7.62 / 7.66 m; frames with the eye inside a metre 4 / 1 / 1 → 0 / 0 / 0; FrameGuard rescues in
  2 of 3 runs → 0 of 3. The live site (`live.mts ACT=jump`, a tap on the touch deck's JUMP): the first jump put the camera inside
  the player's back. Same fix for the Coast and the story (the same follow camera).
- `venue.veniceSidewaysPanels` **1** (group "Hoops · phone budget"; `lib/adventure/venice/hubUi.ts` `VENICE_SIDEWAYS_PANELS`): on a
  sideways phone (the app's rule: landscape and at most 520 px tall) the first-visit hint and the walk-up card sit in the top-left column
  (top 4 rem, 17.5 rem wide) instead of across the middle of the screen, where the camera keeps the player. Found on the production
  build at 844 × 390: the hint hid all but the player's legs on a fresh arrival, the card all but their feet back from Court 1 (you
  land inside the ring, so the card is up at once). Upright and desktop get no new class. 0 = today's place. **Ships ON**; the new
  corner is a layout choice the owner's eye should confirm (`lib/adventure/venice/hubSideways.test.ts`).
- No knob: the hub now shows the shared pause screen (`PausedLayer`). A phone switched to another app pauses the hub (ModeHarness
  `onHidden`), the touch deck is drawn only while playing, and the hub had no pause screen: back on the page, a frozen park with no
  controls (`arrive.mts ACT=hide`: 2 of 2 stayed paused; a stick push does not wake it). Measured on the production build: the
  pause screen is up on return, one tap brings the controls back (2 of 2).

## arena-calls, 2026-12-01: the phone cost of the owner's Physics Arena switch flips (for the record; the owner decided)

Phone tier (390×844 upright, mobile tier, 4× CPU throttle, SwiftShader, `?perf=off`, seed 7), 3 rounds on the esbuild rig page
(`scripts/probes/arena-calls/perf-calls.sh`), the phase-4 code. **off** = `arena.teamRings`, `physicsHands`, `fouls`, `knockdowns`,
`setV1`, `soccerApron` all 0 (the arena before 2026-12-01); **on** = the shipped defaults; **arms** = the shipped defaults plus
`arena.physicsArms` 1 (shipped OFF). Ranges over the 3 rounds; frame = the JS work a frame (ms).

| mode | side | load (s) | frame p50 | frame p95 | draws |
|---|---|---|---|---|---|
| tennis (control) | — | 16.9–19.4 | 22.4–25.8 | 41.3–54.4 | 62 |
| arena 1v1 | off | 15.2–19.0 | 20.8–22.1 | 39.2–57.4 | 71 |
| arena 1v1 | on | 16.3–21.0 | 20.5–23.9 | 42.0–48.9 | 77–78 |
| arena 1v1 | arms | 16.0–16.3 | 21.8–26.3 | 42.9–52.2 | 77 |
| arena 3v3 | off | 18.5–22.4 | 32.0–36.4 | 54.7–81.9 | 124 |
| arena 3v3 | on | 20.6–21.5 | 34.2–42.6 | 60.3–83.6 | 130 |
| arena 3v3 | arms | 19.3–20.7 | 31.5–37.7 | 54.6–71.7 | 132–144 |
| arena 3-point | off | 13.2–15.3 | 19.7–20.6 | 36.2–44.0 | 61 |
| arena 3-point | on | 13.2–13.8 | 18.7–20.8 | 36.9–39.3 | 62 |
| arena soccer | off | 13.4–14.9 | 21.0–23.1 | 37.3–52.2 | 54 |
| arena soccer | on | 12.6–13.5 | 19.2–21.0 | 40.4–45.7 | 55 |

Read: the 1v1, the 3-point contest and soccer stay inside the control's own spread (load ±2.5 s, p95 ±13 ms between rounds). The 3v3
is the one that moves: its frame median reads 2–6 ms higher with the six on (34.2–42.6 against 32.0–36.4; the p95 ranges overlap), +6
draws (the set's cage and the two ring meshes) — the cost the set and the rings were measured at when they were built (look pass and
plan §9: +5 draws, p50 +1 to +4 ms). The arms (setting 1: 24 kinematic capsules in the 3v3) add no cost past the noise. Pictures, the
same seed and moment, before (all six 0) / after (shipped): the hoops 3v3 shows the cage rail, the ground to the horizon and the
rival's red ring; soccer the dark floor past the boards (lane scratch `arena-calls/look/`).

## trim-3v3, 2026-12-01 (owner: the hoops 3v3 is over its phone row, "Trim it back under the limit"; no visible change)

Group "Hoops · phone budget". The 3v3's phone row (`lib/babylon/config/mobileBudget.json` `threevthree`: budget 208 draws) was over
on the merged release: worst frame 231 upright, 253 sideways (`_perf-sweep.mts`, phone tier, RASTER 4, seed 7, `?perf=off`, as
shipped). Where the draws went (`scripts/probes/trim-3v3/draws.mts`: every draw of every frame attributed to its pass, mesh and
material): the bodies are ~60 % of the frame (each inked part draws three times: the ink hull, the part, the hull's depth); both
worst frames were shadow-cache re-bakes about 0.93 s into play (60 shadow draws against the usual 29), with or without the 3v3
camera (it only had more of the court on screen at that moment); the rest of the shadow pass was the merged bodies, one draw a part.
- Not a knob (the same map): the 3v3's pass ring (`3v3_mark`) is declared a shadow mover (`ShadowCache.markShadowMover`). Hidden when
  the cache baked, it was taken for scenery; its first showing and its first move each re-baked the map. As a mover it is drawn into
  the map every frame it shows, where the second re-bake put it anyway.
- `perf.bodyShadowJoin` **2** (`core/bodyMerge.ts` `BODY_SHADOW_JOIN`, new): a merged body's parts that draw alike in the shadow map
  share a draw there (a stand-in mesh on the merged mesh's geometry, one sub-mesh per class; the parts are laid class by class, which
  the camera pass's sort does not see). 1 = exact joins only (the skin, top and shorts of a rival; the alpha-tested hair keeps its
  draw); 2 = and the shoe, which culls its back faces, joins them drawn two-sided; 0 = a draw per part, as before. Shadow draws a
  frame 29 → 19 (1) → 14 (2). Same-frame pixel A/B (`draws.mts` JOB=ab: one frame rendered join on / on / off / off / on in one task,
  the render loop and the scene's per-render hooks held, pixels read back; upright 780×1688 and sideways 1688×780 at 0.9, 3 and 5 s):
  level 1 changed 0 px in 6 of 6 frames; level 2 0 px in 5 of 6 and 15 px by 1/255 in one; the on/on control 0 px in all. **Flag:**
  2 is not bit-identical (above); 1 is, and is the fallback, but leaves the sideways worst frame at 212.

Result (3 runs a side, as shipped): worst frame **184 / 184 / 184 upright, 207 / 207 / 207 sideways** (was 231 / 253); median
180 / 185 (was 195 / 200). JS work a frame and load inside the run-to-run noise. The row's measured draws are now 207 (budget
unchanged). Finding, not changed: the same runs read 106 / 129 active meshes at the worst frame (before the trim too), over the row's 98.
The shared code's other users, the same sweep one run a side before / after (worst draws, upright / sideways): 1v1 89 / 100 → 86 / 97
(its shadow pass 10 → 7), Dunk 69 / 76 → 69 / 76, Venice 56 / 61 → 56 / 61. The 1v1's same-frame A/B (join on / off, 1 s and 3 s, upright
and sideways): 0 px changed in 4 of 4 frames.
No visible change, the pictures (seed 7, 3 s into play, phone backing, 3 runs a build a side, `draws.mts` JOB=shots): a seeded run
does not always land in the same game state (the rivals' accessories and spots vary run to run), so two pictures of the BEFORE build
differ by 0.2–0.45 M px; where a before run and an after run landed in the same state the whole frame is identical, 0 px of 2.96 M
(upright: before run 2 = after run 1; sideways: before run 3 = after run 2); every other before/after pair differs by the same
amount as before/before.

## owner-calls-2, 2026-12-01: the owner's round-2 picks (docs/OWNER-DECISIONS.md, "2026-12-01, round 2")

The switch flips are recorded in each knob's own row above (from → to). New here:

- `arena.checkResetSec` **4 s** (group "Physics arena"; `lib/babylon/arena/arenaConfig.ts` `CHECK_RESET_SEC`, read in
  `PhysicsArena3v3Mode`'s rules): **a bug fix, ON.** Found when the arms shipped at 2. In the 3v3 nobody moves during the check, so a
  check pass knocked loose (by an arm or a hand in its path) was never gathered: it rolled off the floor and the game stood in the
  check for good. Measured in the headless suite's 3v3 (the scripted player, 3 minutes, reseeded 1001–1010): arms 0, 0 of 10 games
  stuck; arms 2, 1 of 10 (seed 1007: the check stood 132 s, the ball fell off the world); arms 1 (not shipped), 10 of 10. After this
  many seconds with a loose ball in the check, the check is set again from the same side (seed 1007: the longest check 5.4 s).
  0 = never (the stuck game, as before). `scripts/physics-arena-tests.ts` now asserts no 3v3 check lasts 15 s (with the fix off it
  fails on seed 1007: the mutation check).

### The card photo's speed check (owner: "Turn it on (after a speed check)"): passed, `ui.cardDepthV1` 0 → 2

Two production builds of this branch served side by side (`scripts/probes/owner-calls-2/hold.sh`, `walk.mts --job=card`): side 0 =
card 0 (and menu 1), side 1 = card 2 (and menu 2; the menu knob does not reach a game page); everything else identical. Phone tier
(390 × 844, DPR 3, touch, 4× CPU, SwiftShader), `?perf=off`, 3 runs a side, the sides taken in turn. Card = the start card's first
frame; picture = its picture ready (the drawn art painted, or the photo decoded); READY = `[data-splash-phase="ready"]`; all from
navigation start. Football is a second control: the gridiron ships no photo, so the knob draws the same picture there.

| Mode | Side | Time to READY (s) | median | Card first frame (ms) | Picture ready (ms) | Layout shift |
|---|---|---|---|---|---|---|
| 1v1 (Venice photo at 2) | card 0 | 32.2 / 33.7 / 32.8 | 32.8 | 4167 / 4215 / 3510 | 11143 / 10624 / 9022 | 0.007 |
| 1v1 | card 2 | 33.3 / 31.6 / 29.8 | 31.6 | 4090 / 3453 / 3713 | 9563 / 3681 / 3908 | 0.007 |
| tennis (the owner's control; it has a photo too) | card 0 | 21.9 / 20.8 / 21.4 | 21.4 | 3976 / 3660 / 3613 | 6373 / 5784 / 5838 | 0.020 |
| tennis | card 2 | 20.7 / 22.2 / 22.9 | 22.2 | 3899 / 4422 / 4160 | 5803 / 6558 / 6364 | 0.021 |
| football (no photo: untouched) | card 0 | 25.1 / 24.5 / 27.4 | 25.1 | 3901 / 3665 / 3564 | 5894 / 5490 / 6321 | 0.019 |
| football | card 2 | 27.4 / 25.7 / 27.5 | 27.4 | 3774 / 3854 / 3719 | 6375 / 6021 / 6128 | 0.019 |

Read: time to READY moves -1.2 s on the 1v1 and +0.8 s on tennis, inside the control's own noise (football, which the knob cannot
touch, moved +2.3 s between the same two builds). The card's first frame is the same (3.5–4.4 s on both). The picture is up sooner with
the photo on the 1v1 (median 10.6 → 3.9 s: the drawn art is painted in the page at 4× CPU; the photo is a 100–180 kB file). Ships at 2.
Pictures: lane scratch `owner-calls-2-card-before-after.jpg`, `owner-calls-2-play-before-after.jpg` (`ui.menuDepthV1` 1 → 2: the hero
picture behind the list).

### For the record: the arena's three picks and the zones' haze on a phone (the owner decided; measured after)

The esbuild page (`scripts/probes/owner-calls-2/record.sh` inside `depth-world/hold.sh`; `_perf-sweep.mts`: 390 × 844 upright, DPR 3,
the mobile tier, 4× CPU, SwiftShader, `?perf=off`, seed 7), 3 rounds, one gate hold each. **Before** = `arena.horizonV1` 0,
`arena.materialsV1` 0, `arena.physicsArms` 0 (and `look.zoneHaze` 0 for the zones), set through the feel override; **after** = the
shipped defaults (horizon 3 the links, materials 1, arms 2; haze 0.5). Load = to playing (s); p95 = the JS work a frame (ms).

| Mode | Side | Load (s), rounds 1 / 2 / 3 | Frame p95 (ms), rounds 1 / 2 / 3 | p50 (ms) | Draws | Textures (MB) |
|---|---|---|---|---|---|---|
| tennis (control) | — | 18.6 / 20.9 / 17.5 | 47.5 / 65.9 / 51.1 | 24.5–28.0 | 63 | 52 |
| arena 1v1 | before | 15.5 / 16.3 / 15.0 | 43.3 / 39.6 / 45.4 | 21.7–22.2 | 78 | 54 |
| arena 1v1 | after | 15.8 / 16.3 / 16.2 | 52.4 / 41.8 / 47.0 | 23.4–24.6 | 78–80 | 59 |
| arena 3v3 | before | 16.1 / 15.4 / 16.0 | 68.2 / 66.9 / 61.8 | 34.1–36.8 | 130–131 | 93 |
| arena 3v3 | after | 16.8 / 16.7 / 16.9 | 66.1 / 69.6 / 69.8 | 35.7–37.1 | 131–132 | 98 |
| arena soccer | before | 13.8 / 13.6 / 13.6 | 34.9 / 46.6 / 38.4 | 19.2–24.3 | 56 | 50 |
| arena soccer | after | 13.9 / 13.9 / 13.4 | 36.3 / 43.3 / 36.9 | 19.9–20.6 | 57 | 56 |
| Venice hub | haze 0 | 14.4 / 16.5 / 14.6 | 45.0 / 41.1 / 41.1 | 21.1–21.8 | 48 | 83 |
| Venice hub | haze 0.5 | 15.6 / 15.6 / 16.1 | 55.8 / 47.5 / 50.1 | 22.5–24.5 | 48 | 83 |
| Coast | haze 0 | 14.5 / 14.4 / 14.1 | 56.6 / 60.8 / 57.6 | 26.9–31.0 | 90–95 | 83 |
| Coast | haze 0.5 | 14.0 / 14.5 / 14.8 | 66.8 / 62.6 / 58.9 | 29.5–31.7 | 90–95 | 83 |

Read: the arena loads 0.0–0.9 s slower with the three on (the links photo and the grain are painted at load), +1 to +2 draws and +5 to
+6 MB of textures; its frame p95 moves -2 to +9 ms, inside the tennis control's own round-to-round spread (47–66 ms). The haze is one
fog density (no mesh, no texture, no draw): the Coast is unchanged within the noise; the hub's p95 read higher in all three rounds
(+6 to +11 ms), still inside the control's spread, and the "after" side always ran second in a round, so part of it may be the box's
drift. Not a frame cost the change can have by construction; worth a look on a real phone. Pictures (the same seed and game-clock
moment, upright): lane scratch `owner-calls-2-arena-before-after.jpg` (3v3: the links past the walls, the glass board with its painted
square; soccer: the links and the cord nets).

## trim-meshes, 2026-12-02 (owner: the hoops 3v3's active meshes are over its phone row, "Trim it back under 98"; no visible change)

Group "Hoops · phone budget". The 3v3's phone row (`lib/babylon/config/mobileBudget.json` `threevthree`: budget 98 active meshes) read
106 upright, 129 sideways at the worst frame on the merged release 1c77a9be (as shipped: `hoops.threeVThreeCam` 1, `perf.bodyShadowJoin`
2; phone tier, RASTER 4, seed 7, `?perf=off`). Where they went (`scripts/probes/trim-meshes/meshes.mts`: the worst-active frame's full
list): the Venice baked palms were the largest single source — every palm copy in view is its own active mesh (an instance of the hero
palm's trunk or fronds; 34 palms, 68 copies): 30 of 106 upright, 44 of 129 sideways. Then the six bodies (~25), the 14 accessory pieces,
~35 single set pieces.
- `perf.thinLodProps` **1** (`scene/thinLodBatch.ts` `THIN_LOD_ON`, new; mounted from `nexus/veniceBoardwalk.mountVeniceDunkDressing`):
  on the phone tier each palm part draws its copies in view as one batch per detail level (thin instances): exactly the copies Babylon
  would have drawn with that level that frame, judged the way the scene judges them, in its order. The copies only leave the camera's
  pass; the shadow map keeps every caster as it was. At most 6 active meshes for all the palms. 2 = every tier; 0 = each copy its own
  active mesh, as before.
  - The same picture, held by construction: the same matrices bit for bit; the same shader as the copies' own instanced draw. Babylon
    lights a thin instance with its own normal transform, which differs from a plain instance's for a palm (its frond's turn under the
    palm's taller-than-wide scale): measured first, fronds up to 115/255 apart. The palm materials carry a plugin (`FelThinExactNormals`)
    that sends only the batches down the plain-instance branch; an original palm's compiled shaders hash the same as before.
  - Found on the way: a mount that computed the copies' matrices early moved the 3v3's opening camera 1.3 m (the high view's
    first-frame ray picks palms whose matrices Babylon has not computed yet — a pre-existing quirk, not changed). The batches compute
    nothing at mount; the opening camera is the old one frame for frame for 197 frames, and within 0.22 m over the 6 s, the before
    build's own run-to-run spread (0.22 m).
- Same-frame A/B (`meshes.mts` JOB=ab: one frozen frame rendered trims on / on / off / off / on in one task, pixels read back; upright
  780 × 1688 and sideways 1688 × 780, at 0.93 s (the worst frame), 1.07, 3 and 5 s): **0 px changed in 8 of 8 frames**; the on/on and
  off/off controls 0 px; draws identical in every pair. Side by side (off | on | diff): lane scratch `trim-meshes/evidence-final/`.

- Found on the way (2): the copies first left the camera's pass on layer 0, and in the Dunk (where meshes come and go) the body merge's
  guard gave them the default layer back, so the copies drew as well as their batches (+6 draws, +6 active meshes). They now move to a
  layer no camera here draws (`THIN_HIDE_MASK`, not 0), and a copy whose layer anything else changes keeps that layer and leaves the
  pass again.

Result (`_perf-sweep.mts`, 3 runs a side, as shipped): worst frame active meshes **83 / 83 / 83 upright, 91 / 91 / 91 sideways** (was
106 / 129); draws unchanged, 184 upright and 207 sideways (budget 208, the sideways headroom untouched). The row's measured active meshes
are now 91 (was 81, a stale 2026-10-14 reading; budget unchanged at 98). The three runs were taken one commit before the layer fix
above; the final code's same-frame A/B at the worst frame reads the same 83 / 91 active meshes and 184 / 207 draws, 0 px changed.
The shared code's other users (the same sweep, one run a side, before → after; worst active meshes / worst draws, upright · sideways):
1v1 68 / 100 · 97 / 110 → 45 / 86 · 62 / 110; Dunk 57 / 69 · 82 / 76 → 45 / 69 · 52 / 76; Venice hub 57 / 56 · 93 / 61 → 36 / 56 ·
45 / 61. None worse; the 1v1's upright worst draws read lower in the after run (no draw was cut there: run-to-run).

## owner-calls-3, 2026-12-02: the hub planters on a phone (docs/OWNER-DECISIONS.md, "2026-12-02"; for the record, the owner decided)

`venue.hubMidgroundV1` 0 → 1 is recorded in the knob's own row (depth-world section). Measured after the flip, on the esbuild phone
page as the `mobileBudget.json` rows are measured (`scripts/probes/owner-calls-3/record.sh` inside `depth-world/hold.sh`;
`_perf-sweep.mts`: 390 × 844 upright and 844 × 390 sideways, DPR 3, the mobile tier, 4× CPU, SwiftShader, `?perf=off`, seed 7,
6 game seconds), 3 rounds, one gate hold each, tennis as the control. **Off** = the same build with `venue.hubMidgroundV1` 0 through
the feel override (the look before); **on** = as shipped. The two hub sides swap order each round (off first in rounds 1 and 3).
Load = to playing (s); worst draws and worst meshes = the frame of play with the most (the budget row's measure); p95 = the JS work
a frame (ms). `node scripts/probes/owner-calls-3/summary.mjs <out>` prints the table.

| Mode | Phone | Side | Load (s), rounds 1 / 2 / 3 | Worst draws | Worst active meshes | Frame p95 (ms), rounds 1 / 2 / 3 | Textures (MB) |
|---|---|---|---|---|---|---|---|
| tennis (control) | upright | — | 18.0 / 20.5 / 19.5 | 100 | 44 | 42.2 / 54.1 / 46.1 | 52 |
| tennis (control) | sideways | — | 16.3 / 17.4 / 15.6 | 113 | 54 | 55.2 / 66.0 / 54.6 | 52 |
| Venice hub | upright | off | 19.0 / 16.3 / 16.9 | 56 | 57 | 49.9 / 45.4 / 46.7 | 83 |
| Venice hub | upright | **on** | 17.4 / 17.3 / 17.6 | **61** | **62** | 46.8 / 57.9 / 59.0 | 84 |
| Venice hub | sideways | off | 16.9 / 16.9 / 17.4 | 61 | 93 | 46.7 / 47.9 / 54.3 | 83 |
| Venice hub | sideways | **on** | 16.8 / 16.8 / 15.4 | **66** | **98** | 56.5 / 68.4 / 49.6 | 84 |

Draws, meshes and textures were the same in all three rounds on every side. Read:
- **Cost:** +5 draws and +5 active meshes at the worst frame, both ways up; +1 MB of textures (two textures: the planter's colour map
  and the 64² footprint). Load moved +0.5 s upright and -0.1 s sideways (medians), inside tennis's own 2.5 s spread.
- **Frame p95:** on minus off, round by round, upright -3 / +12 / +12 ms, sideways +10 / +21 / -5 ms; tennis moved 12 ms (upright)
  and 11 ms (sideways) between rounds of the same build. Mixed and mostly inside the control's spread, but leaning higher in four of
  six pairs; a few ms of real cost cannot be told from the box's noise here. Worth a look on a real phone.
- **Against the hub's row (`venice_hub`: draws 56, active meshes 65, textures 88):** with the planters ON the hub is **over its row**:
  draws 61 upright (+5) and 66 sideways (+10); active meshes 98 sideways (+33; upright 62 is inside). Textures 84 are inside. **It
  was already at or over before the flip:** off, draws 56 upright (at the limit) and 61 sideways (+5), active meshes 93 sideways
  (+28). The row's recorded measurement (46 draws, 58 meshes) does not match today's hub with the planters off either; why it went
  stale is not traced here. Shipped ON regardless (the owner's decision); the row and its budget are not edited here (lane trim-meshes holds
  `mobileBudget.json` today).
- Pictures (seed 7, 3 s after playing, upright 390 × 844 at DPR 2, the arrival view: one planter island stands left of the way to
  Court 4): lane scratch `owner-calls-3-hub-planters-before-after.jpg`; the single frames `rec/shots/r1-venice_hub-390x844-{before,after}.jpg`.

## trim-threepoint, 2026-12-03 (owner: "3-Point is well over its phone limits when sideways" → "Trim it back under the limits"; no visible change, no gameplay change)

Group "Hoops · phone budget". The `threepoint` phone row (`lib/babylon/config/mobileBudget.json`: 264 draws, 93 active meshes) read
**219 draws / 79 active meshes upright and 317 / 137 sideways** at the worst frame on the merged release 3a0a6246 (as shipped; phone
tier, RASTER 4, seed 7, `?perf=off`; reproduced exactly by this lane, and by the knob at 0 on the new build).
Where they went (`scripts/probes/trim-threepoint/`: `run.sh` holds, `ab.mts` JOB=trace / diag / ab; trim-meshes' `meshes.mts` for
the per-frame breakdown):
- **Draws.** Play sideways is ~235–246 draws a frame; the worst frames were the phone shadow cache **re-baking the whole venue** (+36
  to +77 draws in that frame), each set off by a ball doing what balls do here: a flight ball shown for a shot, then moving; a rack
  ball hidden as it is taken, then carried to the hand; the 25 rack skins settling into the bake two seconds in (the money rules
  rebuild them after load); and the occluder fade hiding, then showing, the palm on the camera's line at the first corner rack.
- **Active meshes.** Sideways 137 = the eight bodies (40: each 4–6 meshes, the eyes, sock and accessories kept apart from the inked
  parts), the racks (35: 22 ball copies in view, 5 stands, 5 LED strips, legs, aprons, board), the Venice venue (24), props (18),
  the crowd (9), effects, decals and the HUD (11). Every one of them puts pixels on screen in the frozen worst frame (hidden one at a
  time and compared: only one lamp head drew nothing), and none would be culled by its box instead of its sphere.

- `perf.threePointTrim` **1** (`modes/ThreePointMode.ts` `THREE_POINT_TRIM`, new; 0 = as before):
  - Every ball (the hand's, the flight pool, the 25 rack balls and their leather) and the Venice palms are **shadow movers from the
    start** (`ShadowCache.markShadowMover`, trim-3v3's pass-ring precedent): drawn into the map each frame they are shown, which is
    where the re-bakes put the balls anyway. Nothing re-bakes for a ball or a faded palm. Cost: ~5 shadow draws on an ordinary frame
    (the rack balls 2, the palms ~3; they are instances), so the median frame moved 138 → 143 upright and 235 → 236 sideways.
  - The rack balls' leather (instances of one hidden template per look) draws as **one thin-instance batch per look**, and the five
    stands (five boxes of one size and material) as **one batch** — `scene/thinLodBatch.ts`, the palms' batching, with
    `mountThinGroup` (new, for plain meshes of one shape and look: material, vertex data compared value for value, per-mesh look) and
    `unmountThinLod` / `setThinLodTag` (new: the racks are rebuilt on a restyle, and the A/B holds a tag off). The same matrices, the
    same shader; the copies only leave the camera's pass, the shadow map keeps every caster.
  - Found on the way (caught by the A/B below, fixed before shipping): Babylon keeps a thin-instance buffer on the **geometry**, and
    the money look is a clone sharing the plain look's geometry, so the second batch's buffer replaced the first's — the plain rack
    balls vanished (5,525 px, up to 239/255, at 1.27 s upright). A second batch on one geometry now gets its own copy of the vertex
    data (the same values); held by a unit test that fails without it. Picture: lane scratch
    `trim-threepoint/evidence-final/found-on-the-way-balls-missing-before-the-fix-sbs.jpg`.
- **Same-frame A/B** (`ab.mts` JOB=ab: one frozen frame rendered on / on / off / off / on in one task, the render loop stopped,
  pixels read back; upright 780 × 1688 and sideways 1688 × 780, at 1.27 s (the old palm re-bake), 3.17 s (the old flight-ball
  re-bake), 5.05 s (the old rack-ball re-bake) and 5.45 s (the worst active frame)):
  - the batches on vs off: **0 px changed in 8 of 8 frames** (the A/A, off/off and on/on-again controls 0 px); sideways active
    meshes 100–107 on vs 127–131 off, draws −4.
  - the shadow movers: the map as it is (movers over the bake) vs the map **re-baked from scratch on that very frame** (every static
    drawn again, the light's frustum fitted to every caster now — what the old code showed on a frame where a ball had just re-baked
    it): **0 px changed in 8 of 8 frames**; the re-baked frame cost +33 draws, the spike that is gone.
  - Two separate loads (trims on, off, on again) are not a fair test here: the game is not at the same moment in two loads (the
    on/on control differed by 9,000–65,000 px, and in one load a make had already landed), so the proof is the same-frame one above.
  - Side by side (off | on | diff, and re-baked | on | diff): lane scratch `trim-threepoint/evidence-final/`
    (`batch-<portrait|landscape>-<s>-sbs.jpg`, `shadow-<portrait|landscape>-<s>-sbs.jpg`, `ab-sh.json`).

Result (`_perf-sweep.mts`, as the row is measured, 4 runs a side; runs 1–3 on the commit before the geometry fix, run 4 on the
final build: the counts are the same, only the plain balls' picture differed): worst frame **153 / 153 / 153 / 147 draws upright,
247 / 247 / 241 / 247 sideways** (was 219 / 317; the row's 264); active meshes **75 / 75 / 75 / 69 upright, 113 / 113 / 107 / 113
sideways** (was 79 / 137; the row's 93). The row's measured draws are now 247 (was 220, a stale 2026-10-14 reading; budget unchanged at
264). **Active meshes sideways are still over the row (113 against 93)**: not written to the row (it would read over its own budget),
a finding for the owner. What is left is what cannot be batched without changing pixels or a guarded shared path: the eight bodies'
small separate parts (the sock is kept apart by its 32-bit index buffer, the eyes and accessories by the ink), the Venice venue's
one-of-a-kind pieces, the crowd cards (one atlas cell each), the five LED strips (each its own colour). The next steps and their size:
the sock into the eyes' mesh in `core/bodyMerge.ts` (−7 sideways; touches the merge's same-program guarantee, shared by 1v1, 3v3,
Dunk and the hub), the two lamp posts and the two boats as alike-material batches (−4). Even both leave ~102.
Other modes on the same build, one run each (they share `thinLodBatch.ts`; their palms' path is unchanged): 3v3 184 / 207 draws,
83 / 91 meshes (trim-meshes' reading exactly); the Venice hub 61 / 66, 41 / 50 (hub-budget's exactly); 1v1 100 / 110, 52 / 62;
Dunk 69 / 76, 45 / 52 (both under their rows).

## art-p1, 2026-12-04 (owner: "The models should be console grade" — art plan phase 1, players in-engine; docs/PLAN-ART-10PHASE.md)

Group **"Art · players"**. Six switches, **five shipped ON** (the owner's direction, 2026-12-04: the players first, console grade) and
**the skin scatter shipped OFF** (flagged below: on the rig it cost the desktop its MSAA), and **each at 0 is the look before this phase
exactly**. Every one changes a shader, so each is read once, when a body spawns or a scene
mounts (never mid-play); each also takes a one-load URL value, `?art.<name>=0|1` (as the `look.*` knobs do), for the owner's A/B.
New art: none. The cloth and the LOD pipeline are untouched (art phase 2). Code: `lib/babylon/core/artPlayers.ts` (the switches),
`artPlayersMount.ts` (the one spawn hook, run on the body's first frame so the player's identity has dressed it), and the files below.

- `art.skinScatter` **0 — shipped OFF, flagged** (`core/skinScatter.ts`; desktop and TV only): the skin scatters light under the surface — Babylon's
  screen-space subsurface scattering (the pre-pass renderer writes the skin's lit diffuse, depth and albedo; one post pass blurs the
  diffuse by a skin profile, **1.8 / 0.7 / 0.4 mm** for red / green / blue, `SKIN_SCATTER_MM`, `assumption:` a look number between
  measured skin and what does not read as wax). Translucency stays on. Phones: today's skin, no pre-pass. The pre-pass leaves the SSAO's
  own geometry buffer alone (found on the rig: Babylon's pre-pass disposes it by default, and the whole frame came out blotched).
  **Why it ships OFF:** with the pre-pass on, the frame lost the desktop's 4× MSAA on the rig (stair-stepped brows, hairline and
  silhouettes; scratch `art-p1/final2/onevone-desktop-face.jpg` against `final2-noscatter/`), even with the pre-pass given the pipeline's
  samples. FXAA now runs while it is on, and **did not cure it**: the brows still step (`shipped-scatter/onevone-desktop-face.jpg`
  against `shipped/`). Next step, not taken here: find why the pre-pass's multisampled targets do not resolve on this rig (SwiftShader
  only, or a real GPU too — a real desktop is the judge). Measured cost besides: **+32 MB of render targets
  at 1280×720** (texture readout 456 → 489 MB), so ~+75 MB at the 2.1 Mpx backing cap (`canvasFit.MAX_BACKING_PIXELS`, estimated),
  against the desktop monitor's 512 MB. The owner decides with `?art.skinScatter=1` on his own screen.
- `art.eyeLife` **1** (`creator/eyes/eyeLife.ts`; every body, every tier): the eyes get a wet clear-coat (roughness 0.7 → 0.3, coat 0 → 1
  at 0.06), a catch-light (a small specular dot from a light just above and beside the viewer, `GLINT` 1.6), a lid shadow on the eyeball
  (`LID_SHADE` 0.5 under the upper lid, lighter at the lower lid and the corners), and a **gaze**: the irises turn toward what the head
  is told to watch (SecondaryMotion's look target: the ball in 1v1 and 3v3), up to ±24° / ±15° (`EYE_MAX_YAW`, `EYE_MAX_PITCH`), with
  small glances (every 0.7–2.6 s, ≤ 6°) when it watches nothing. In the hoops modes the head belongs to the PostureLayer (1v1 and
  3-Point stand SecondaryMotion's look down), so the eyes read the posture's own eyes target (`anim/gazeTarget.ts`, one line in
  `PostureLayer.apply`): measured on the rig, the hero's and the rival's eyes turned to it (UV shift up to 0.05 / 0.07) while the
  watchers glanced. No eye bones exist (the 22-bone spec), so the iris moves by shifting
  the UV on the eyeball's disc in the shader; the two eyes' discs are mirrored in u (measured: du/dx −0.76 left, +0.77 right).
- `art.hairFlow` **1** (`creator/hair/hairFlow.ts`; desktop and TV only): the hair's shine becomes a band across the strands, broken
  strand by strand — PBR anisotropy steered by a generated flow map, on the Creator's code-built hair (none before; 0.75, roughness
  0.62 → 0.46) and the MakeHuman hair cards (0.6 → 0.8, roughness 0.5 → 0.42). Phones: as before.
- `art.heroBrows` **1** (`core/heroBrows.ts` + the generated `heroBrowsData.ts`; desktop and TV only): brows and upper lashes on the
  kit body (every guest's and player's hero; the forge rivals already wear brows). The brow is the rivals' MakeHuman eyebrow003 card,
  **bound to the body's surface** (`scripts/probes/art-p1/brow-fit.mjs`: each brow vertex a point on a base-mesh triangle plus a
  lift), rebuilt in the body's own space, skinned to its Head and carrying its face morphs; its strands are drawn in code from the
  card's measured shape. The lashes grow from the upper lid margin (the base mesh's eye-hole boundary). Two parts per hero, never
  inked, cast no shadow. `assumption:` the brows' colour is a fixed near-black brown, not the hair colour. Phones: none (the body rows).
- `art.rivalFit` **1** (`core/accessoryFit.ts` `headEllipse`, `core/accessories.ts`): the headband is an **oval** fitted in the body's
  frame at the moment of the fit (the mode may have turned the root since the spawn) at 7.2 cm under the crown (`BAND_BELOW_CROWN`),
  from the skin's full extent in a ±2.5 cm slab (`BAND_HALF`: the back of the skull's vertex rows are ~3 cm apart, and a percentile of
  points stopped short of the back), standing 7 mm off the skin (`BAND_EASE`), 1.6 cm thick (was a circle at 8.5 cm, ±1.2 cm slab,
  1.2 cm off, 2.2 cm thick). Measured off the files: the circle was 11.2–11.5 cm in radius on the kit body and three rivals; the oval is
  7.9–8.9 cm across by 8.1–9.9 cm front to back. `assumption:` the numbers. **The rival's faceted tee is not a normals fix**: measured, its normals
  are already smooth (0.2° from area-weighted, no flat triangles); the facets are its 720 triangles — art phase 2/4's work.
- `art.inkHeadOff` **1** (`visual/AnimeInk.ts` `INK_HEAD_OFF`; the owner's call, 2026-12-04: "OFF on heads in the sports modes"): the
  sports' contour leaves the head — the outline shader's hull is shrunk by each vertex's weight on the Head bone (fading in up the neck),
  and a part that rides the head alone (eyes, hair cards, the Creator's code-built hair, brows) draws no hull. The party modes keep the full anime line. No new
  uniform or variant: the bone rides in the renderer's own `offset` (a negative width carries it). WebGPU's trial: only the head-only
  parts drop their line.

**The phone rows, re-measured** (`_perf-sweep.mts` the way the rows are measured: the zone page, 390×844 and 844×390 at DPR 3, mobile
tier, SwiftShader, 4× CPU, seed 7, RASTER 4, 6 game s, `?perf=off`; the worst frame of both orientations; knobs on vs `?art.*=0`):

| Row | Draws on / off (budget) | Active meshes on / off (budget) | Texture MB on / off (budget) | Bodies |
|---|---|---|---|---|
| `onevone` | 101 / 101 (202) | 53 / 53 (83) | 130 / 130 (256) | 4 |
| `threevthree` | 207 / 207 (208) | 91 / 91 (98) | 166 / 166 (174) | 8 |
| `dunk` | 134 / 134 (173) | 79 / 79 (81) | 201 / 201 (220) | 7 |
| `threepoint` | 241 / 247 (264) | **107 / 113 (93)** | 160 / 160 (173) | 8 |

Every number holds or drops with the knobs on. **3-Point's sideways active meshes are over its row with the knobs off too** (113 at this
base, 64c4cd3b): a finding for the owner, not this lane's — phase1-finish holds the 3-Point trim. Found on the way: mounted inside the
spawn, the eyes' shader arrived a frame after the player's identity cloned them and the phone's merged hero waited on it — 3v3 sideways
read 210 / 94 (over the 208 draws); the art hook now runs on the body's first frame (`artPlayersMount.ts`), and 3v3 reads 207 / 91.
`assumption:` the sweep's 6 game seconds hold the rows' worst frame, as they do for the rows' own measure.

**Pictures** (`scripts/probes/art-plan/art-shots.mjs`, the real 1v1 on the hoops-gap rig, the game's own light and post, 1280×720 desktop
and the 390×844 DPR 3 phone; session scratch `art-p1/`): `before/` (base 64c4cd3b), `shipped/` (as shipped), `shipped-scatter/`
(`?art.skinScatter=1`), `final-off/` (every `art.*` at 0), `final2-noscatter/`; each `onevone-<desktop|phone>-<face|face34|body|rival-face|court>.jpg`
with a `onevone-shots.json` of the counters. The frames are the game's own moments, so two runs never show the same pose: the A/B is
by eye (knobs at 0 read as `before/`), not by pixels. **Shader compiles:** every new variant is made while the body spawns (the plugin and
the anisotropy at the first frame inside the load; the brows' material compiled at once). The hitch probe's "after the intro" count read
0 on every run, but the rig's game clock never left the intro on SwiftShader, so it is not the play-time proof; total programs compiled
by the 14 s still: desktop 180 (before) → 197, phone 139 → 147. **Frame cost:** SwiftShader is a CPU rasteriser; its timed frozen frame
moved within its own run-to-run noise (desktop 28–45 ms either way) — no GPU number was taken.

## art-pipeline, 2026-12-04 (art plan phase 2, the pipeline; owner: KTX2 "Yes, add it", meshoptimizer "Yes, make it official", "Full detail on desktop/TV, auto-scaled for phones")

- `perf.autoLod` **0, new** (`core/autoLod.ts` `AUTO_LOD_ON`; `core/CharacterLibrary.ts` picks the file, `core/autoLodDistance.ts` the far
  switch): 1 = on the phone tier the kit body loads its LOD1 and every rival its LOD2 (`scripts/art/lod-build.mts`: meshoptimizer triangles,
  KTX2 maps), and an opponent under 4 % of the screen's height wears LOD3's triangles; desktop and TV always load the full body. Ships 0:
  measured on the phone rig the 1v1 row's draws (101 → 110) and active meshes (53 → 62) went up with it on; texture memory dropped on every
  row measured (3v3 166 → 138 MB, 93 MB at the GPU's rate). See OWNER-DECISIONS "owner 2026-12-04: art phase 2, the pipeline".
- `art.clothSway` **0, new** (`core/clothSway.ts` `CLOTH_SWAY_ON`): 1 = the bottom 35 % of each jersey and short trails the hips, outward
  only (never into the skin): gain 0.0045 s (about 3 cm at a 7 m/s sprint), cap 4 cm, spring ω 12 rad/s ζ 0.62 (settles in about half a
  second). New feel numbers, off until the owner has seen it (owner 2026-11-13: cloth motion as a sway in the renderer).

## phase1-finish, 2026-12-04 (owner card v14, 2026-12-03 22:39 UTC: 3-Point sideways, "Do the two safe cuts, then raise to the measured number"; no visible change)

Group "Hoops · phone budget". The two cuts lane trim-threepoint named (its section above), each behind its own knob, each proved 0 px
changed in the same frozen frame (`scripts/probes/phase1-finish/`: `run.sh` holds the static zone page on :3981, `ab.mts` JOB=set /
sock), then the `threepoint` row re-measured as shipped and its active-mesh budget raised to the measured worst frame (the owner's pick).

- `perf.bodyIndexJoin` **1** (`core/bodyMerge.ts` `BODY_INDEX_JOIN`, new; 0 = as before). Every mode with a merged body (the phone tier).
  A court body was 3–4 meshes: the skin; the clothes and hair; the eyes and the sole; and the **sock alone**. The sock is a garment the
  kit gives an atlas at load, so its triangle list is 32-bit, and the merge kept parts of different index widths apart because Babylon
  writes the width into a material's defines (`VERTEX_PULLING_INDEX_BUFFER_32BITS`, read only by vertex pulling, a WGSL path; no GLSL
  shader reads it). Now parts apart **only** by their width share a mesh: the merged buffer stays 16-bit when the group fits (the eyes
  and the sole draw exactly as merged before), and the sock's sub-mesh counts as its own program only when the two compiled shaders are
  the same text but for that one `#define` line, neither uses vertex pulling, and their attributes, uniforms and samplers match
  (`sameProgramButIndexWidth`, checked on every build; anything else and the parts keep drawing). A lone part joins only when its
  vertices are copied exactly (`indexJoinPlan`): the player's kit body wears its parts on copies of the rig in another bind space, and
  its sock joined that way changed up to 540 px sideways in the first A/B, so the player's sock keeps its own mesh; the rivals' socks
  (on the body's own rig) join.
- `perf.threePointSetBatch` **1** (`modes/ThreePointMode.ts` `THREE_POINT_SET_BATCH`, new; 0 = as before). 3-Point, the phone tier. The
  set pieces that stand twice in the sideways view draw as one batch each (`scene/thinLodBatch.ts`): the venue's two lamps (`lpost`,
  `lhead`: plain meshes, each lamp its own material of the same values, so `mountThinGroup` with `alikeMaterials`, which compares the
  materials value for value) and the two boats on the water (`sail_billboard_0` and `_1`: thin-instanced masters of the same hull and
  mast, joined by the new `mountThinJoin`, the same matrices bit for bit; their sails differ and stay apart). −4 active meshes and −4
  draws sideways.

**Same-frame A/B** (one frozen frame rendered both ways in one task, the render loop stopped and the per-render hooks held, pixels read
back; upright 780 × 1688 and sideways 1688 × 780, at 1.27 s, 3.17 s, 5.05 s and 5.45 s, the trim-threepoint moments):
- the set batch on / on / off / off / on: **0 px changed in 8 of 8 frames** (A/A, off/off and on/on-again 0); sideways 89–100 active
  meshes on against 93–104 off, draws −4.
- the sock: the bodies as shipped against the same groups with only the sock's sub-mesh taken out and the sock drawing itself (as
  before the join), particles held still for both renders, on the final build: **0 px changed in every frame** — 3-Point 8 of 8 (the
  four moments, both ways up; 7 of 8 bodies joined, the eighth the player's), 1v1 4 of 4, 3v3 4 of 4, Dunk 4 of 4 (at 2 s and 4 s), A/A
  and joined-again controls 0 throughout. The Venice hub joins nothing (its one body is the player's): 0 px, its counts unchanged.
  Active meshes, the same frames: 3-Point −2 upright, −6 sideways; 1v1 −1; 3v3 −5; Dunk −3 sideways (0 upright); the hub 0.
  Pictures (joined | alone | difference × 8): lane scratch `phase1-finish/evidence/sock-join-*.jpg`, `set-batch-*.jpg`, `ab-*.json`.
  Two earlier rounds, not shipped: the player's sock joined (up to 540 px sideways, so it stays apart), and the merged buffer at 32
  bits (0 px against the sock alone too, but the eyes then drew from another width than before, so the shipped join keeps 16).
- Found on the way, not this lane's and not changed: the body merge itself is not bit for bit against every part drawing itself on
  3-Point sideways (the rivals' eyes: 327–536 px, up to 83/255, in 4 of 4 sideways frames on the final build; 0 upright; the 3v3 0–658
  px, the Dunk 1–12 px). The join adds nothing to it (the comparison above), but the merge's "0 px on every look" (perf.bodyMergeOn,
  2026-11-13) does not hold on these frames; a finding for the owner.

Result (`_perf-sweep.mts`, as the row is measured: SEED 7, RASTER 4, 6 game s, `?perf=off`, 3 runs a side): worst frame **153 / 153 /
153 draws upright, 243 / 243 / 243 sideways; 73 / 73 / 73 active meshes upright, 103 / 103 / 103 sideways** (both knobs at 0 on the same
build: 147 / 241 draws, 69 / 107 meshes; trim-threepoint's 113 / 113 / 107 / 113 sideways before). The `threepoint` row: `activeMeshes`
budget **93 → 103** (the measured worst frame, no headroom: the owner's raise), measured activeMeshes 77 → 103, drawCalls 247 → 243,
textureMb 144 → 160; particles left at 0 (run 3 read 18 live particles upright, a finding). Other modes as shipped on the same build, one
run a side: 1v1 86 / 110 draws, 44 / 60 meshes; 3v3 184 / 207, 78 / 85 (was 83 / 91); Dunk 84 / 135, 57 / 76; the Venice hub 61 / 66,
41 / 50 (no sock joins there: the hub's one body is the player's). All inside their rows' draws and meshes.

## touch-2k, 2026-12-04 (owner card v14, 2026-12-03 22:38 UTC: "1v1 touch at the 2K bar"; docs/CONSOLE-1V1-AUDIT.md §4; group "Hoops · touch")

Twelve NEW knobs, **all shipped ON** (the owner picked each one on the card; each 0 is the deck and the game before this lane), pinned in
`lib/feel-panel/knobs.test.ts`. The pure half is `lib/babylon/ui/touch2k.ts`; the deck is `TouchOverlay.tsx`. Dunk, 3-Point, the Venice
hub and every other deck are untouched (only `onevone` / `threevthree` read these). A pad and the keys play exactly as before (below).
**No tuned feel number moved**: the floating move stick (144 px, 72 px to full speed, 10 % dead zone), `hoops.retreatSpeedK` 0.7, the
green (`hoops.jumpGreenScale` 1, card pick #5: no change), the pass variants on a pad are all as they were. What changed shape is flagged.

| Knob | Shipped | What it does (0 = before) |
|---|---|---|
| `hoops.retreatScreenRead` | **1** | 1v1 ball handler: the backpedal is a pull within 55° of **screen-down** (and more than 90° from the facing) instead of "more than 120° from the facing". 1 = on a touch screen; 2 = every device; 0 = the facing read. **Flagged:** the retreat cone's shape is a felt rule (2026-10-24); the cap itself is unchanged |
| `touch.sprintRing` / `touch.sprintRingK` | **1** / 1.25 | push the move stick past a ring 1.25 × its full-speed radius (90 px from the landing) = sprint, released inside 0.9 of the ring; it sends the TURBO pad's R2, and the TURBO pad leaves the deck |
| `touch.dribbleZone` / `touch.dribbleZoneRadiusPx` | **1** / 40 px | the dribble stick floats: its centre lands under the thumb (a landing is home, never a move), full flick at 40 px (the reader's flick ring at 29 px ≈ 4.7 mm); one finger owns it |
| `touch.layoutSettingsOn` | **1** | STICK SIZE (80–130 %) and LEFT-HANDED on the CONTROLS card (READY, the touch list, 1v1 / 3v3), this device only (`fel.touch.layout.v1`) |
| `touch.passSwipe` / `touch.passSwipePx` / `touch.passTapMs` | **1** / 22 px / 90 ms | 3v3 touch PASS: tap = the pass, swipe up = lob, swipe down = bounce pass; off the ball (BALL!) a plain press |
| `hoops.passMarkBoost` | **1** | 3v3: the ring under the man the pass will reach is 1.3× and beats while you hold the ball |
| `touch.deckContext` | **1** | 1v1 touch labels follow the play: SHOOT ↔ STEAL (hold = hands up), POST UP / SIT DOWN (L2, a toggle), GLASS (R1, a toggle, inside the bank band), BOX OUT (L1, held, ball off the rim) |
| `touch.wideDiamond` | **1** | the hoops diamond 148 → 176 px |

**The pass controls, and why these gestures** (card pick #6, "Mirror 2k" — the feel, not the system): the receiver is chosen by aiming the
move stick (the left thumb, already there; `lockTarget`), and the ring under him now beats, in the colour of the pass. The three passes
are all on the one PASS button so the right thumb never reaches for a second one: a **tap** is the pass, thrown at the lift (or 90 ms
into a still press) — no double-tap window to wait out; a **swipe up** is the lob (the ball goes up), a **swipe down** the bounce (the
ball goes to the floor), thrown the moment the thumb has travelled 22 px. A vertical swipe is the most reliable gesture on glass (no
timing to hit, no second tap to land) and reads the same for both hands. The old touch reads (hold = lob, double tap = bounce) stay behind
the knob (`touch.passSwipe` 0), and a pad and the keys keep them exactly. No quick / flashy pass: none fit without a fourth gesture
(sideways is left free for it).

**Measured** (before = `1c4f17dd`, after = this lane; the audit's own probes, extended additively):

| Item | Before | After | Probe |
|---|---|---|---|
| #1 screen-right + TURBO from the check | **3.04 m/s, locked in the backpedal** (left 6.39) | **6.39 m/s** (left 6.39); every mirrored pair of 15° bearings equal; down, down-left, down-right still the backpedal at 3.04 | `console-1v1/retreat-cone.mts` (`SCREEN=1`) |
| #1 the pad / keys controller | — | **identical** (retreat-cone without SCREEN; `move-feel/stick-feel.mts` byte-identical before / after) | as named |
| #2 sprint from the left thumb | no (TURBO on the right thumb, 11.2 mm from SHOOT, 27.9 mm from the dribble stick) | yes: past **15.1 mm** upright / 13.1 mm sideways; inside it 0.97–1.0 at full tilt (no sprint); held through a right-thumb flick and a SHOOT press / release, nothing lost | `touch-2k/deck2k.mjs` |
| #3 flicks meant (2 mm landing, 7.4 mm flick, ±12° aim) | **57 %** (27 % wrong, 16 % none) | **93.7 %** (6.3 % wrong, 0 none); 5 mm flicks 93.5 % (were 27 %) | `console-1v1/touch-flick.mts` (kind `zone`) |
| #3 accidental (rest 0.5 s, 3 mm landing / a 3 mm roll) | **15.2 %** a move, 11.7 % PAUSIN' / 2.6 % + 24 % | **0 % / 0 %** | same |
| #3 a thumb landing 20 / 40 px off centre sends | 0.42 / 0.83 upright | **0 / 0** | `deck2k.mjs` |
| #11 a second finger on the dribble control | it took the stick, and its lift **zeroed** the first finger's push (lost touch) | ignored; the first finger keeps (0, −0.75) throughout | `deck2k.mjs` |
| #8 closest round buttons, edge to edge | **−4.6 px** (overlap) upright, −3.9 sideways | **15.2 px = 2.5 mm** upright, 12.9 px = 2.1 mm sideways | `deck2k.mjs` |
| #6 a plain touch pass reaches the game | press + the 120 ms double-tap window (≈ 145 ms) | at the lift (a 60 ms tap: ≈ 70 ms), ≤ 90 ms on a still press; swipes as soon as they travel 22 px | `deck2k.mjs`; FEEL-PANEL "Hoops · passing" for before |
| touch → motion | press → bus 0.2–1 ms, the game 2 frames | the same (sprint and moves on the event that crosses the line) | `deck2k.mjs` |

**The real 1v1 in the hoops-gap rig** (seed 7, PRO, upright 195×422, `QS=dummy=1`; the rig's stick arrives as a pad's would, so the screen
read is forced with `hoops.retreatScreenRead` 0 vs 2): jog **right 3.03 m/s held in the backpedal vs left 4.34** → **right 4.33, left 4.34**;
TURBO right 6.35 / left 6.37 on both (on this seed the turbo run turned out of the backpedal before it locked; headless from a set facing it
did not: 3.04 → 6.39). **Pad / keys unchanged** (`input` tests, every touch-2k knob 0 vs the defaults, each run twice): stick onset 33 ms,
90 % pace 233 / 283 ms, reversal 200 ms, 8 / 8 flicks standing and jogging at 17 ms, shot meter and body 17 ms — identical in all four runs.
The shot's "ball up 5 cm" and "tapped mid-spin" rows vary run to run with the rival's play (33–200 ms; 17 or 217 ms) and the repeats cross
over (the second default run matched the first knobs-off run exactly), so they are the rig's noise, not a change.

**Finding, flagged (pick #3's target):** the audit's thumb model aims with a ±12° Gaussian error. For ANY eight-way reader that error sets
a ceiling: eight equal 45° ways can be read right at most 93.9 % of the time (the shipped `dir8Of` ways, 49.6° axes and 40.4° diagonals,
93.5 %). The floating zone reaches that ceiling (93.1–93.7 % across landings 1–3 mm and flicks 5–10 mm) with **0 %** accidental. 95 % is
reached from a ±10° aim (97.5 %; ±8° 99.2 %). Reaching it at ±12° would need fewer than eight flick directions — a change to the move map,
the owner's call, not done. Everything the touch surface itself adds (the landing, the rest, a second finger) is now zero.

**Flagged layout trade:** the wider diamond puts SHOOT 42.1 mm from the right thumb's corner upright (37.6 before; the audit's arc bar is
40 mm); POST UP / PASS at the bottom slot is 29 mm. The 1v1 diamond on defence keeps STEAL where SHOOT is.

## cam-impact, 2026-12-04 (owner card v14, 2026-12-03 22:38 UTC: 1v1 on a phone — the upright camera "Build it to try side by side", slow-mo on the biggest plays "Yes", the kickoff whip and the shader compiles from docs/CONSOLE-1V1-AUDIT.md's next-deploy cut, the rival's timing "You can tune it")

The bar: **"The next deploy basketball wise should compete against 2k."** (a feel benchmark only; nothing copied). Measured on the hoops-gap
rig (esbuild dev bundle, SwiftShader, the deterministic 1/60 s clock, PRO, upright = 195 × 422, the 390 × 844 phone's shape, unless
named) with the audit's own probes (`console-1v1/camera-ext` + `camera-analyze`, `move-feel/feel-ext` + `console-1v1/cam-move`,
`hoops-gap/perf.mjs`) and three new ones in `scripts/probes/cam-impact/` (`kickoff.mjs`, `stops.mjs`, `poster-ext.mjs`; `--selftest` on
the first two). The base is `1c4f17dd`, measured in the same session.

### Group "Hoops · camera"

- `hoops.highCamUprightPreset` **0 (ships OFF: the owner compares the two on the panel)** — on a phone held upright the 1v1 high view
  stands closer, lower and more behind the play, blended in by the screen's shape (exactly as the deck band is), so the athlete is drawn
  larger while the same fit keeps him, the rival and the rim on screen. A phone on its side and a desktop never change (unit-tested equal).
  Its four numbers, each a knob (used only with the switch on):
  - `hoops.highCamUprightDistM` **8.5 m** (the view's 11.2), `hoops.highCamUprightHeightM` **4.2 m** (6.8): the view looks down ~21° (27°).
  - `hoops.highCamUprightSideDeg` **12°** (32°): from more behind, the rim, the rival and you stack up the narrow screen.
  - `hoops.highCamUprightLift` **0.28** (the view's `hoops.highCamPortraitLift` 0.34): the bottom band kept clear for the deck. At 0.34 a
    closer eye only backed away again to the same size: the first try (7.5 m, 4.6 m, 10°, band 0.34) measured a back-away median of
    1.49× and the hero at 9 % (8 % without). The band is what bound it.
  - Side effect, measured headless (`console-1v1/retreat-cone.mts`, `SKEW` = the swing + 0.7°): with the preset's 12° swing a push to
    screen-right from the check runs at 6.39 m/s with TURBO (it is 101° off the facing, outside the 120° retreat cone); with the 32° swing
    it locks into the 3.04 m/s retreat (audit gap #2).
- `hoops.highCamPunchBoost` **0.35 (ships ON)** — added to the high view's punch share (`HIGH_CAM_PUNCH` 0.25, unchanged): 0.6 of the
  follow's push-in, so a poster's 0.85 pulse is a 16 % push-in (was 7 %). 1v1 only (the 3v3 team view keeps 0.25); none under reduced
  motion. 0 = as before.
- `hoops.kickoffCamClean` **2 (ships)** — the press that skips the broadcast intro CUTS to the high view (the letterbox still opens
  over INTRO.skipSec). The cause of the audit's #9: `TargetCamera.getTarget()` is the target of the last RENDERED frame, so the
  hand-over eased toward its own previous frame and snapped to the high view when it ended. 1 = the eased orbit, to the high view's real
  look (`CameraDirector.playTarget`: the target rebuilt from the rotation setTarget just wrote): no snap, the hero on screen, but it turns
  up to ~390 °/s through the 0.35 s orbit (headless). 0 = as before. A follow camera's hand-over (SELECT / C) eases to its real look at
  1 and 2. One existing test, the eased orbit's, now pins the knob to 1 (`HighSidelineCam.test.ts`, flagged).

### Group "Hoops · big plays" (all ship ON, the owner's "Yes"; all OFF under reduced motion)

- `hoops.bigPlaySlowMo` **1**, `hoops.bigPlaySlowSec` **0.25 s**, `hoops.bigPlaySlowScale` **0.4×** — a poster (mine or his), a dunk
  blocked at the rim (mine at the rim, his rim protector's, his swat at the bump) and an ankle-breaker that drops him (`broke === 'hard'`)
  play a slow beat: the GAMEPLAY clock (gameFeel's `slowBeat` inside `timeScale`, so the harness slows the mode's dt; the dunk flights'
  real-time clock reads `slowScale` too) and the animation clock (JuiceKit `slowMo`, which now returns its own end) together. The
  player's next input ends both at once (ModeHarness, beside the intro skip), so a beat never eats a press or bends a shot window. One
  at a time (1 s apart). Never in online play. 0 = none, as before.
- `hoops.bigPlayBuzz` **1** — a phone that can vibrate (Android: `navigator.vibrate`) buzzes on a cross's catch (12 ms), an
  ankle-breaker (24-40-36) and the biggest plays (40-50-70); those handle cues buzzed a gamepad only. A phone with no vibration API (iOS
  Safari) gets a soft white edge flash (110 ms) on the biggest plays instead (the audit's fallback: the sound, the banner and a visual
  cue). 0 = as before.

### Group "Hoops · phone budget"

- `perf.hoopsShaderWarm` **1 (ships ON; it does not solve the audit's finding, flagged)** — the 1v1 load asks every enabled, visible
  mesh for its shader (`isReady(true)`, the repo's `prewarmMeshes`) and waits at most 2.5 s; one not ready by then compiles on first
  sight, as before. 0 = as before. Measured on the phone profile (`hoops-gap/perf.mjs`: 390 × 844, DPR 3, touch, 4× CPU, the prod
  bundle, 5.5 s of play): programs linked in play **9 → 8** (three runs: 8, 8, 8); the 13 that linked on the READY card now link in the
  load (load 100 → 119 links; READY 13 → 0). Asking the meshes hidden at the end of the load as well (a rig-only experiment) also gave 8.
  So the 8 left are not meshes the load never drew: they are new VARIANTS of the PBR bodies' and props' materials (clear-coat, sheen,
  subsurface; one standard material with the pre-pass defines) made after play begins, on the phone tier only (the desktop-profile rig,
  `scripts/probes/cam-impact/compile-diag.mjs`, saw 0 materials rebuild and 2 links in 900 played frames). `assumption:` a define that
  changes once play starts (a reflection probe's first render, the pre-pass renderer of the replay, a phone-tier light or shadow swap);
  the next step is the same diagnostic on the phone profile. Load time moved inside the box's noise (time to first play 51.6 s base,
  49.9–60.0 s lane, SwiftShader on a shared machine).

### The rival's timing (`hoops.aiTiming*Ms`): measured, not tuned

The owner's standing "You can tune it" covers `hoops.aiTiming{Rookie,Pro,Elite}Ms`. They are the spread of the rival's own SHOT release
(`core/SharedShot.ts aiRelease`, `hoops/rulebook.ts aiTimingSigmaSec`); nothing on the defender's side reads them, so they cannot move the
stops on the player's possessions (the audit's AI-defender gap, top-12 #10). **No number changed.**

Measured: the rig shows that no shot timing number moves the stops (the same seed, 12 of my possessions, the PRO spread at **10, 38 and 150
ms: 1 stop, 10 releases, 9 contested, all three identical**). On the lane's final build over four seeds (7, 11, 13, 17; 38 of my
possessions; `cam-impact/stops.mjs`, `--selftest`): **3 stops (0.79 per 10: 2 strips, 1 block), 1 block in 36 releases, 8 releases
uncontested (4 after a move that beat him)**.
The base, seed 7 (11 possessions; the audit's sample): 1 stop (0.91 per 10), 6 of 11 releases uncontested (3 after a beat). The bar is
1–4 stops per 10 (A2). What it needs instead: a beaten defender who RECOVERS (a trail from behind and a contest or a chase-down hand on
the release: today nothing contests a shot once he is beaten) and blocks that happen (1 in 36 releases); both are defender code, the audit's
#10 fix sketch, not a number on the owner's permission. The habit read is the longer arc.

### Measured, before → after (rig; base `1c4f17dd` vs the lane)

| Read | Before | After | How |
|---|---|---|---|
| Hero's drawn height, upright, natural play (p10 / p50 / p90 of the screen height) | s7 **6 / 9 / 12 %**, s11 **6 / 10 / 11 %** | preset ON: s7 **8 / 12 / 15 %**, s11 **9 / 14 / 16 %** (OFF: as before) | `console-1v1/camera-ext` + `camera-analyze`, 3 600 frames NODRAW, 195 × 422 |
| …drawn at 390 × 844, the same game frames | 9 / 10 / 12 % | 11 / 15 / 17 % | the same, drawn, 330 frames |
| Hero, rival and rim all on screen, upright | 97.2 / 97.5 % | 98.8 / 98.6 % (rim 99.97 %) | the same |
| Feet in the deck's band (bottom 30 %) | 1.3 / 0.6 % | 0.9 / 1.4 % | the same |
| A fixed point's wobble (the rim), p99 | 0.98 / 1.05 px | 1.18 / 1.38 px (a closer view magnifies the truck's residual; over the 1 px bar) | the same |
| A phone on its side, preset ON vs OFF | — | identical, every frame (camera diff 0) | 2 400 frames |
| Kickoff: worst camera turn outside a cut / frames over 120 °/s / one-frame snaps / hero off screen | **1 896 °/s / 16 / 1 / 13 frames** | **0 °/s / 0 / 0 / 0** (one cut on the press frame) | `cam-impact/kickoff.mjs` (`--selftest`) over the first 120 live frames; 0 = before measured on the lane build too: identical |
| Camera turn at stops, cuts and reversals (jog, sprint, cut, reverse) | 0 °/s | 0 °/s, preset OFF and ON (the high view never turns: angular jerk 0) | `move-feel/feel-ext` + `console-1v1/cam-move`, `QS=dummy=1` |
| …the eye's slide at those, p50 m/s (jog / sprint / cut / reverse) | 1.9 / 1.5 / 1.0 / 1.9 | preset ON: 3.1 / 4.6 / 1.3 / 0.8 (closer, so the same run is a bigger move on screen) | the same |
| Slow beat on a big play | none | gameplay clock 0.4 and the clips 0.4 for 0.25 s after the hit-stop (the rival swatted my double-clutch at the bump, a rim block; a POSTER itself was not caught on the rig: the probe's poster set-up was swatted at the bump in all four attempts, seeds 7 and 11, also with the old dice read; the same call sits on the poster flush, held by the unit tests) | `cam-impact/poster-ext.mjs`, drawn 260 × 562 |
| The high view's punch share | 0.25 | 0.6 (1v1) | unit-tested |
| Shader programs linked in play (phone profile) | 9 | 8 | `hoops-gap/perf.mjs` |
| Draws / active meshes (phone profile, median) | 86 / 45 | 86 / 45 (preset ON 85 / 44); in the slow beat 80–82 / 40–41; the dev rig's worst frame in the poster run 101 / 53 | the `onevone` row: 202 / 83 — inside |

## art-courts, 2026-12-04 (art plan phase 5, "Courts in-engine: floor, glass, light and crowd life"; owner: "The models should be console grade", "Start the next jobs")

Group "Art · courts". Four NEW knobs; each 0 is the court exactly as before (held by the same-frame A/B below). No new art file, no
watchers added round the 1v1 and 3v3 courts (card d1-watchers is the owner's), no AI file, no particle. Mounted once by the light rig
after load (`lib/babylon/scene/artCourts.ts`, from `LightRig.captureVenue`), on the four hoops courts only (1v1, 3v3, the Dunk and its
duel, 3-Point). Values: 0 off, 1 desktop and TV, 2 phones too.

- `art.courtLight` **1, new** (`scene/artCourts.ts` `COURT_LIGHT`): the venue's own light on the court's shiny things.
  - The venue capture (`VenueReflection`: one picture of the place, taken once at load, 256 px) now runs on desktop on the hoops courts
    (it was the TV tier only): the ball, the glass and the sealed court reflect the palms, the sky and the stands, not the mood's
    gradient. Nothing per frame. The hoop scan keeps the gradient (measured: the venue's pink sky in the scan's paint took orange out of
    the rim, `rimOrange` 181 → 171 on the 3v3).
  - A rim light on the **ball** (desktop and TV), aimed like the players' kicker (behind the subject, toward the lens), in the place's own
    key colour (the location's sun: Venice the mood's kicker `#ffd0a0`, Blossom `#FFE0BF`, Orbit `#E4ECFF`, Canopy `#FFE9B0`, the rooftop
    `#FFD9A0`), intensity = the mood's kicker × `COURT_RIM_GAIN` **0.85** (new look number). No shadow, no draw. The hoop was in the
    first cut and came out for the rim's sake (same measurement).
  - Key / fill / rim per court, then: key = the mood's sun (unchanged), fill = the hemisphere plus the venue capture's reflections (new on
    desktop), rim = the players' kicker (unchanged) plus the ball's (new).
  - 2 = phones too, at 128 px. **Finding:** on the phone rig the capture never completes (no `[FEL-PROBE]` line in four modes: the scene
    never reports ready for `executeWhenReady` on the phone tier), so 2 changes nothing on a phone today; `look.venueProbeTiers` 2 has the
    same path. Not chased here. Ships 1.
- `art.courtVarnish` **1, new** (`COURT_VARNISH`): a clear coat on the court (`PBRMaterial.clearCoat`, intensity **0.5**, roughness **0.08**,
  new look numbers) — the floor's planar mirror of the players (desktop, `GlossyFloor`) gets a sharp lacquer layer over it, and the sun
  and the lamps catch as hard highlights. `assumption:` "the wood floor" is the indoor arena's (phase 6, an owner call): none of the five
  hoops courts is wood today, so the varnish goes on the court each place has (a sealed acrylic court is clear-coated too). 2 = phones
  (the layer over the gradient; 0 draws, a shader cost on the court's pixels that SwiftShader cannot time). Ships 1.
- `art.glassBackboard` **1, new** (`GLASS_BACKBOARD`; `visual/glassBackboard.ts`): the scanned hoop's painted board turns to glass with no
  new art. A material plugin on the scan leaves out the board's inside (a box in the scan's own units, measured on `hoop.glb`: the slab
  spans x ±1.084, y 2.678–3.95, z 0.06–0.14; the ring's back at z 0.15 is never cut), keeping the scan's outer 6 cm as the frame, the rim's
  plate, and painted lines drawn in the shader (a 4.8 cm border and the 57 × 43.5 cm shooter's square, its bottom line on the ring's
  height, so the rim keeps a white line behind its back half; paint albedo 0.95 plus a 0.16 lift, new look numbers). Desktop and TV: a
  glass pane per hoop where the slab was, the Physics Arena's glass value for value (16 % of the light, roughness 0.04, `#d8f3ff`;
  `PANE_GLASS`, held equal to `arenaCourt.GLASS` by a test), reflecting the venue capture: +1 draw per hoop, no shadow. Phones (2): no
  pane, no mesh, no draw — a screen-door (3 pixels in 16 keep a glass tint, a 4×4 ordered dither). The board still throws its solid
  shadow (the shadow map draws the scan with its own depth shader): a finding, left.
- `art.crowdReactions` **1, new** (`visual/crowd/crowdLife.ts` `CROWD_REACTIONS_ON`): the crowds already there react to the play.
  - Eight reactions (was four): `make` (applause in place, two claps), `dunk` (out of the seats, arms up twice, back down), `block` (up
    fast, hands to the head — the "ohh"), `buzzer` (the whole crowd up at once, no ripple, three cheers), beside cheer, groan, stand and
    finish (unchanged). All from the ten baked clips (`crowdReact.ts`; the phone's cards follow the same director). Start: the first fans
    0.01–0.03 s after the call, a ripple of 0–0.25 s (`FAST_START`; new timing numbers).
  - Who hears: the Dunk's and 3-Point's stands (the meter's reports now name the play: posterize / highlight_dunk → dunk, block → block,
    big_make → make; every other sport's stands hear the meter exactly as before) and the Venice boardwalk rail on all four hoops modes
    (it heard nothing: "scenery"). The plays come from the mic's calls (`ModeMic.say`: 'game.make', 'game.three', 'game.dunk',
    'game.poster', 'game.block', 'three.make', 'three.buzzer', 'dunk.make', 'game.win' …), the same calls that start the commentary —
    no mode file changed. The rail cheers longer for a bigger play (make 0.35 … dunk / buzzer 1 of `Onlookers.cheer`).
  - Limit (art phase 6): the crowd bodies' arms are not skinned for clapping (`docs/ART-PROMPTS.md` §5b), so a "clap" is the bodies'
    spine and legs; the clips' names are the vocabulary the new bodies will fill.

**The same-frame A/B** (`scripts/probes/art-courts/court-shots.mjs`: the hoops-gap dev rig, the game's own camera 8–10 s into play, the
loop stopped; one frozen frame rendered with every part on, off, on again, and each part off alone; a development build's
`window.__FEL_ART_COURTS__` switches the parts at runtime; desktop 1280 × 720, phone 390 × 844 at DPR 3). On-again equals on in every
frame; each part off alone shows what it moves. **The rim's visibility** (32 points round each ring projected; the most orange pixel
within ±3 px against the median of the pixels 5–9 px above it; RGB colour distance / luma difference, higher = the rim stands out more;
control `--selftest`):

| Court, view (desktop) | knobs off (as before) | shipped (on) | what moved it |
|---|---|---|---|
| 1v1, play camera | 149.9 / 61.9 | 147.3 / 74.5 | the glass only (light and varnish off alone: identical to on) |
| 1v1, 5.5 m in front of the rim | 109.1 / 25.8 | 94.2 / 31.8 | the glass |
| 3-Point, play camera (final build) | 195.3 / 62.2 | 207.9 / 113.2 | the glass only |
| 3-Point, close | 113.7 / 24.6 | 120.4 / 54.0 | the glass |
| 3-Point, play camera (first run, an earlier moment) | 171.1 / 43.2 | 140.7 / 74.2 | the glass only |
| 3v3, play camera (first build: the hoop still lit) | 161.7 / 57.3 | 147.0 / 66.1 | — |
| Dunk, play camera (the far hoop, a few pixels) | 142.1 / 19.5 | 120.4 / 61.7 | — |

**Flag (the rim rule):** the glass raises the rim's LUMINANCE contrast in every frame measured (+20 % to +216 %) and moves its colour
distance both ways (−15 % to +6 %): behind the rim's back half there is now the bright sky or the shops through the glass instead of the
board's dark slate, so the orange loses its blue backdrop and gains a light one. `assumption:` a thin line at distance reads by its
luminance edge more than by its hue, so the rim reads as well or better; the owner's eye is the judge, and `art.glassBackboard` 0 puts
the painted board back. A denser pane does not help the colour (alpha 0.3 / 0.45 in the same frames: 1v1 146.4 / 144.7, 3-Point 207.9 /
207.5 against 147.3 / 207.9 at the shipped 0.16): the pane is pale. The first cut also lit the hoop and swapped its reflection; both
took orange out of the rim itself (3v3 `rimOrange` 181.5 → 170.9) and came out before shipping (now 176.1 → 172.8 on the 1v1, 200.1 →
197.3 on 3-Point: the pane's light behind the ring's thin pixels).

**The phone rows** (`_perf-sweep.mts` as the rows are measured: the esbuild zone page, SEED 7, RASTER 4, 6 game s, THROTTLE 4,
`?perf=off`, upright and sideways, `CHECK=1`; one run a side; worst frame). "Before" = every art knob at 0; "options at 2" = light,
varnish and glass all at 2 (the phone options) and the reactions on. **As shipped (1) no art-courts knob reaches the phone tier but the
crowd reactions, which draw nothing new, so the shipped phone rows are the "before" column.**

| Row (budget draws / meshes / MB / particles) | before: draws / meshes / MB / particles, upright · sideways | options at 2 |
|---|---|---|
| `onevone` (202 / 83 / 256 / 12) | 96 / 46 / 130 / 0 · 106 / 56 / 130 / 0 | 96 / 46 / 130 / 0 · 107 / 57 / 130 / 0 |
| `threevthree` (208 / 98 / 174 / 12) | 185 / 76 / 166 / 0 · 186 / 71 / 166 / 0 | 186 / 71 / 166 / 0 · 186 / 71 / 166 / 0 |
| `dunk` (173 / 81 / 220 / 12) | 82 / 57 / 201 / **13** · 134 / 76 / 201 / 12 | 82 / 57 / 201 / **14** · 134 / 76 / 201 / 13 |
| `threepoint` (264 / 103 / 173 / 0) | 153 / 73 / 160 / 0 · 243 / 103 / 160 / 0 (the row's own measured 243 / 103) | 147 / 67 / 160 / 0 · 237 / 97 / 160 / 0 |

Every draw, mesh and texture figure is inside its row both ways; the ±1 draws and meshes (and 3-Point's −6, the same 147 / 153 split trim-threepoint saw between its runs) are run-to-run (the phone options add no mesh
and no draw by construction: the glass is a screen-door in the scan's own shader, the varnish a shader layer, the capture never runs on
the phone rig). **Finding, not this lane's:** the Dunk's live particles read 13 upright with every art knob at 0, over the row's 12
(`CHECK ✗ dunk.particles 13 > budget 12`), and 14 with the options on (no art-courts code makes a particle; run-to-run). Lane
phase1-close holds the Dunk's particles. `mobileBudget.json` is not changed.

Pictures (lane scratch `art-courts/evidence/`): `<court>-desktop-court|hoop-before-after*.jpg` (left off, right on; the `-final` pair is
the shipped build), `<court>-phone-court|hoop-before-after.jpg` (the options at 2), the crowd strip `dunk-desktop-strip-sheet.jpg`,
`dunk-desktop-strip-stands-zoom.jpg`, `dunk-phone-strip-sheet.jpg`.

## phase1-close, 2026-12-04 (Phase 1 of docs/PLAN-FINISH-10PHASE.md, "Basketball: smooth on phones": the particles lane phase1-finish left open; no visible change)

Group "Hoops · phone budget". Who puts the live particles in 3-Point's and the Dunk's worst frames on the phone rig, measured with
`scripts/probes/phase1-close/particles.mts` JOB=census (the sweep's page, profile, clock and pad; every frame, each live system's name,
count and emitter): 11 runs on the merged release 22a0d241 (the Dunk's sixth was cut by its job's timeout).

- **The Dunk (12, 14, 13 upright; 12, 12 sideways, against the row's 12; the phone ceiling is 8).** Every frame over the ball trail's 4
  was the preload's **shader-warm bursts**: dust, net, sparks and confetti, fired one a frame at (0, −60, 0), 60 m under the court, only
  to compile their shaders (`DunkMode.preloadContestSet`, RUNUP-STALL-2). They lived their whole life (up to 1.4 s), unseen, and took the
  phone ceiling's room. A leftover, not an effect anyone sees.
  - `perf.dunkWarmClear` **1** (`modes/dunkContestDefer.ts` `PRELOAD_WARM_CLEAR`, new; 0 = as before): for the preload's span an
    after-render observer clears each warm burst at the end of the frame that drew it (`EffectsKit.clearWarmBursts` / `clearWarmBurst`:
    stop and reset; a pooled system is idle on its next update). Its shader is compiled by then. The preload's pinned loop line is unchanged.
  - **Same-frame proof** (`particles.mts` JOB=shot SEL=warm on the knob at 0: the frozen frame rendered with the warm bursts drawn and left
    out in one task, the render loop stopped and the per-render hooks held): **0 px changed in 4 of 4 frames where they were live**, upright
    780 × 1688 and sideways 1688 × 780 at 0.32 s and 0.57 s (A/A, left-out A/A and drawn-again controls 0; at 1.0 s none were live). They cost
    2–4 draws in those frames. Pictures: lane scratch `phase1-close/evidence/dunk-*-warm-sbs.jpg`.
  - After (`_perf-sweep.mts`, 3 runs a side): **4 live particles** (the trail) in every run. Side effect: in the preload's ~1.5 s a real
    burst finds the room the warm particles held, so it can come out at the size it always asked for.
- **3-Point (0 in all 6 census runs; 18 in one of phase1-finish's).** Nothing is wrong: the 18 is **the net splash on a make**
  (`ThreePointMode`, "THE NET ANSWERS", `EffectsKit.burst(RIM, 'net')`, 18 particles), whenever a make lands inside the 6-second window.
  A 40-second census found it at 7.43 s, then **the hot hand's ball trail** (19 live, from 9.17 s). Both are effects players are meant
  to see: on the frozen sideways frame the splash is **1,513 px** (up to 87/255) and the trail 290 px (`evidence/threepoint-landscape-*`,
  the rim ×2 in `threepoint-landscape-7.45s-net-splash-zoom.jpg`). A perfect or money make adds 20 sparks. The row's 0 was measured in windows
  with no make. Nothing can be capped here with 0 px changed, and the limit is not raised by this lane: an owner choice (OWNER-DECISIONS,
  2026-12-04 phase 1 close).

**The four rows, 3 runs upright and 3 sideways** (`run.sh sweep`, as shipped, SEED 7, RASTER 4, 6 game s, `?perf=off`; per metric the
three runs, upright | sideways):

| Row | Draws | Active meshes | Bodies | Texture MB | Particles |
|---|---|---|---|---|---|
| onevone | 96 / 86 / 86 \| 106 / 107 / 97 | 46 / 44 / 44 \| 56 / 57 / 51 | 4 | 130 | 0 |
| threevthree | 185 / 185 / 186 \| 206 / 206 / 206 | 76 / 76 / 71 \| 84 / 84 / 84 | 8 | 166 | 0 |
| dunk | 82 ×3 \| 131 ×3 | 57 ×3 \| 76 ×3 | 7 | 201 | 4 ×3 \| 4 ×3 |
| threepoint | 153 ×3 \| 243 ×3 | 73 ×3 \| 103 ×3 | 8 | 160 | 18 / 18 / 18 \| 0 / 0 / 18 |

Written to `mobileBudget.json` (measured only, no budget moved): onevone particles 10 → 0; threevthree 207 → 206 draws, 91 → 84 meshes,
145 → 166 MB, 10 → 0 particles; dunk 67 → 76 meshes, 183 → 201 MB, 10 → 4 particles. Not written: threepoint particles 18 (over its 0),
and onevone 107 draws / 57 meshes / 130 MB and dunk 131 draws, which are now so far under their budgets that the table's own rule
(a budget is at most the measurement × 1.2 plus slack) would fail. Those keep their older readings until the owner chooses.

**The Dunk's scene guard.** `scripts/hoops-phone-budget-tests.ts` `SCENES.dunk`: the player's kit body and the rival dunker modelled
(the cast's costliest), the five rail onlookers' textures (the rail, one file each), the Dunk's own Venice (court `'dunk'`: its crowd
cards, rail and full-size maps kept), and the base measured above (74 draws, 63 meshes, 46 MB over the ledger). Held to its row like the
other three (131 / 173 draws, 76 / 81 meshes, 201 / 220 MB), with its own controls: every phone rule "as before" reads 98 meshes (over
81), and the body merge alone off reads over 81 too. Mutation-checked: +24 MB of venue textures fails it (225 > 220); a blinded control
fails it. A second inked rival in frame still fits (81 of 81 meshes): the row's 20 % headroom, the same for every hoops row. The scene
census behind the model (`hoops-p08/scene-census.mts`, now with `PROFILE=landscape`): the sideways worst frame draws the player, the rival
and two un-inked onlookers (one draw a part, no shadow).

**On the merged release** (lane/finish-release at ee8f3662, after art-p1 and art-pipeline merged into this lane: the phone eyes, the head's
ink off, the headband; one run per mode and orientation, each its own short gate hold): onevone 84 / 44 upright and 95 / 51 sideways;
threevthree 184 / 71 sideways; dunk 129 / 76 / 7 / 201 MB / 4 particles sideways; threepoint 151 / 73 upright (0 particles in that run) and
241 / 103 sideways (draws / active meshes). Every number is at or below the 3-run worst above, so the rows' values hold as an upper bound.
1v1 and 3v3 got cheaper with art-p1 (the head's ink is off), which widens card item 2: at these readings 3v3's active-mesh budget (98) is
also looser than the table's rule allows (71 × 1.2 + 10 = 96).

## ai-defender, 2026-12-04 (owner 2026-12-04 "Start the next jobs"; the card's "1v1: a rival who actually defends" → "Build it now"; docs/CONSOLE-1V1-AUDIT.md top-12 #10, HOOPS-GOAL-GAP #1, #3, #6; group "Hoops · AI defender")

The bar: **"The next deploy basketball wise should compete against 2k."** (a feel benchmark only; nothing copied). cam-impact proved the
rival's timing knobs (`hoops.aiTiming*Ms`) have no path to the stops on the player's possessions: what was missing was defender behaviour.
Every switch below is new, its 0 the rival before, and none of the tuned numbers moved (`hoops.aiBlockJumpChance` 0.45, the AI's run
3.6 m/s, its sprint ×1.2, the reaction lens 420 / 220 / 120 ms, the bump strip, the contest model, the block geometry are all as they were).
**ROOKIE plays the rival before in all of it** (`hoops.aiRecoverRookie` 0: see the measurement). 1v1 only: the 3v3 never sets a brain's
`recovery`, never leans a Blocker and has no habit book (`aiDefender.test.ts` scans it).

| Knob | Ships | What it does |
|---|---|---|
| `hoops.aiRecoverOn` | **1** | A beaten man (the handler nearer the rim than he is) runs a recovery path on his own legs: the first spot on your line to the rim he can still reach before you (the cut-off: back in front, the contest at the rim), else beside your hip on his side where you will be `aiRecoverLeadSec` from now (the trail: the chase-down). 0 = he ran to a fixed point 60 % of the way to the rim. |
| `hoops.aiRecover3v3On` | **1** | (2026-12-25, branch claude/bold-mayer-in5glq) 3v3: a defender beaten on the ball runs the 1v1 rival's recovery path (cut-off or trail) with the same burst; the recovery only, no cut-off lead, so an unbeaten 3v3 man is unchanged. PRO and ELITE; needs `hoops.aiRecoverOn`. 0 = the 3v3 defence before, exactly. Measured headless only (`scripts/probes/ai-defender/chase-sim.mts --run 3.8`, 300 drives a cell, cut-off lead 0): a turbo spin beat 5 m out, the gap at the release 1.52 → 1.35 m (PRO) / 1.33 m (ELITE) and the contest 0.59 → 0.67 / 0.68; a jog beat and a defender shaken 6 m out are unchanged (0.84; still wide open). Not measured: the 3v3 browser rig, the help defender with it, a phone. A difficulty change: the owner's eye is the judge. |
| `hoops.aiRecoverBurstX` | **1.3** | His top × this while he recovers (4.32 → 5.6 m/s; your turbo is 6.4). The AiMover's accel / brake limits still hold: no teleport. |
| `hoops.aiRecoverLeadSec` | **0.35 s** | How far ahead of you the trail aims. |
| `hoops.aiRecoverRookie` | **0** | ROOKIE gets the whole group too (1). Measured at 1, ROOKIE out-defended ELITE: 3.3 stops in 10, 5 blocks in 22. |
| `hoops.aiChaseJumpOn` | **1** | A man stunned or floored at your gather keeps reading the shot (he never did); the first frame he is back and in reach he gets his read, and on a FINISH with ≥ `aiChaseMinLeadSec` left before its release that read can be a block jump timed to the release (the chase-down; his choice to jump is the gather's own `hoops.aiBlockJumpChance`). A jumper is never chased down. |
| `hoops.aiChaseMinLeadSec` | **0.12 s** | Later than this, he only gets a hand up. |
| `hoops.aiBlockLeanM` | **0.25 m** | His block jump at your release carries his shoulder toward the ball by up to this (a blocker jumps at the ball). Read only at your jumper / finish release (the dunk swats keep a straight jump). The block is still hoops/blocks' hand on the ball: a well-timed straight jump missed by 0.15–0.48 m from the bodies' 1.1 m standoff. |
| `hoops.aiCutoffLeadSec` | **0.2 s** | On a moving handler the on-ball anchor leads your seen velocity by this (≤ 1.2 m), so he gets in front of a drive instead of chasing its corner. |
| `hoops.aiHabitReadOn` | **1** | The side of your last moves is kept (`side:left` / `side:right`: the same flick throws a hesi, an in-and-out or a between-the-legs by the ball hand). A move to your favourite side is read at `Difficulty.tendencyLean`'s strength (PRO adaptRate 0.35, ELITE 0.75 × how far over half of your last 6 it is): he is set for it and slides with the ball (a shade) instead of biting or being beaten. A man off balance reads nothing. |

### Measured, before → after (the hoops-gap rig; base `caf2490b` vs the lane; PRO unless named)

The rig: the esbuild dev bundle, SwiftShader, the deterministic 1/60 s clock, upright 195 × 422, `NODRAW`; my possessions only
(`POSS_SIDES=off`, 12 a seed), the rig's bot on the ball (random flicks, a shot at 2–6 s or inside 1.7 m, turbo on a third of them). Table:
`scripts/probes/ai-defender/defense-table.mjs` (`--selftest`; cam-impact/stops.mjs's stop and contest counts, copied verbatim, plus the
points and the recovery reads). A stop = his strip or his block (cam-impact's definition); charges are counted beside it.

| Read | Before (base) | After (lane, final build) | Bar |
|---|---|---|---|
| **PRO, 5 seeds (7, 11, 13, 17, 23)** | 56 possessions | 57 possessions | |
| Stops per 10 of my possessions (strips + blocks) | **0.89** (5 strips) | **1.40** (4 strips, 4 blocks); pooled over the lane's three PRO runs (173 possessions): **1.62** | 1–4 |
| His blocks / my releases | **0 / 56** | **4 / 49** (173-possession pool: 12 / 143) | up from cam-impact's 1 / 36 |
| Releases WIDE OPEN (contest 0.00) after a move beat him / releases after a beat | **11 / 22** | **5 / 22** (pool: 14 / 68) | down (the audit's 7 / 11) |
| My points per possession (the first shot; free throws not counted) | **1.00** | **0.84** (pool 0.82) | the player still scores |
| Charges drawn | 2 | 2 | |
| Recovery paths run (cut-off / trail) · chase-down jumps · habit reads | 0 · 0 · 0 | 18 / 37 · 4 · 3 | |
| **ELITE, seeds 7, 11** | 24 possessions | 24 | |
| Stops per 10 · blocks / releases · open after a beat · points per possession | 1.25 · 1 / 23 · 4 / 10 · 0.75 | 1.67 · 2 / 20 · 2 / 10 · 0.92 | |
| **ROOKIE, seeds 7, 11** (the group is off at ROOKIE) | 0.91 · 1 / 22 · 4 / 11 · 1.09 | 0.43 · 0 / 22 · 4 / 12 · 1.13 (seed 11 log-identical to the base; seed 7 run-to-run variance) | as before |
| ROOKIE with the group ON (why it ships off) | — | 3.33 · 5 / 22 · 3 / 9 · 0.83 | |
| **The habit** (a bot that only flicks left, seed 7) | ELITE: 4 ankle breaks in 17 moves, no read | ELITE: 3 reads (`side:left`, lean 0.75) from his 4th move on, no ankle break after them; PRO: 0 reads in 15 moves on this sample (at most 35 %) | a repeat is read |

(For reference, cam-impact measured 0.79 stops per 10 and 1 block in 36 on its own build `1c4f17dd`, four seeds, 38 possessions.)

The final build is the lane after merging `origin/lane/finish-release` at `ee8f3662` (art-p1's players and the CI timeout; no gameplay
file); the base bundle is `caf2490b`. Read with care: the rig is no longer frame-identical between two runs of the SAME bundle (two base 3v3 runs of seed 7 split at frame 8, on
the order of the crowd's first lines), so a seed's run is one sample, not a replay; the pooled rows are what to read.

- **3v3**: no 3v3 code reads any of it (scan test). The rig cannot show frame identity any more (base vs base differs as much as base vs
  lane), so the check is the code path plus the three 3v3 runs' shape (8 possessions each, the same kinds of plays).
- **The player's own move set, unchanged**: move-feel's jog / sprint / cut / reverse with the rival stood off (`QS=dummy=1`), base vs lane:
  every number identical (start 3 frames, 90 % pace 233 / 317 / 217 / 217 ms, stops 100 ms / 0.13 m and 150 ms / 0.29 m, slide and pops the
  same). The `input` tests (live rival): every press still answers in 1 frame (meter, body, the 8 flicks standing and jogging 8 / 8 at 17 ms);
  the run-up pace reads move with where the rival now stands.
- Pictures (not committed): `scratchpad/ai-defender/chase-down-strip.jpg` (a shook rival recovers from 2.2 m back to a hand up at 1.1 m,
  contest 0.77), `contact-block-strip.jpg` (after SHOOK HIM, his chase-down jump meets a layup: `geo HIT gap 0.00`; the probe forced his
  choice to jump with the dev seam `luck(0.3)`, the hit is geometry).
- Headless (`scripts/probes/ai-defender/chase-sim.mts`): a man beaten 5–6 m out by a turbo drive is still 2.7 m off at the release with
  the recovery (2.9 m without): a shook defender far from the rim stays beaten, as he should; the recovery wins the closer beats.

## padright, 2026-12-05 (owner card, 02:39 UTC: "'Right runs right' on controllers too?" → "Yes, every device"; group "Hoops · touch")

One NEW knob, shipped ON, pinned in `lib/feel-panel/knobs.test.ts`:

| Knob | Shipped | What it does (0 = before) |
|---|---|---|
| `hoops.retreatScreenReadPad` | **1** | With `hoops.retreatScreenRead` at 1, a **controller and the keyboard** read the 1v1 backpedal by screen direction too (touch already did): a push left or right from the check turns and runs, the same pace both ways; a pull toward the bottom of the screen (within 55°) is still the backpedal. 0 = touch only, as before. `hoops.retreatScreenRead` 0 still turns the screen read off for every device and 2 still forces it on, whatever this says |

**No tuned number moved**: the backpedal's cap (`hoops.retreatSpeedK` 0.7), the 55° cone, the jog, the turbo and every gear are as they
were. Only who gets the screen read changes.

**Measured on the real 1v1** (`scripts/probes/padright/right-runs-right.mjs` + `analyze.mjs` in the hoops-gap rig: seed 7, PRO, the rival
parked, `QS=dummy=1`, the deterministic 1/60 s clock). Each device sends the stick through its own path: **touch** from inside a pointer
event (as the deck's handlers do), the **keyboard** as real key events on the window (D, A, S, Shift), the **pad** as a standard-mapping
gamepad the bus polls every frame (`navigator.getGamepads`). The hero stands at the check facing the rim; the stick is held for 0.5 s.
"Screen" is the direction the body travelled on screen (90° = right); "pace" is the speed at 0.5 s; "turned" is how far the body turned
(0° = the backpedal: chest kept to the rim, backing off sideways). Before = `7fae03b0`, after = this lane, defaults.

| Device | Stick | Before: screen / pace / turned | After: screen / pace / turned |
|---|---|---|---|
| Touch | right | 90° · 4.29 m/s · turned 122° (runs) | 90° · 4.29 · 122° (unchanged) |
| Touch | right + TURBO | 90° · 6.06 · 122° | 90° · 6.06 · 122° (unchanged) |
| **Keyboard** | **right** | 90° · **3.00** · **0°** (backs off) | 90° · **4.29** · **122°** (runs) |
| **Keyboard** | **right + Shift** | 90° · **2.91** · **0°** | 90° · **6.06** · **122°** |
| **Controller** | **right** | 90° · **3.00** · **0°** (backs off) | 90° · **4.29** · **122°** (runs) |
| **Controller** | **right + R2** | 90° · **2.91** · **0°** | 90° · **6.06** · **122°** |
| every device | left | 270° · 4.29 · −58° | the same |
| every device | down (toward the camera) | 180° · 3.00 · 0° (the backpedal) | the same: still the backpedal |

Upright (195 × 422, the phone's shape) and sideways (422 × 195) measure **the same to the hundredth** on every row: the 1v1 view keeps
its 32.7° swing in both, so screen-right is 122.7° off a rim-facing handler either way. Over the first 0.5 s a controller or keyboard
player pushing right now covers **1.70 m instead of 1.25 m** (3.40 vs 2.50 m/s on average; with turbo 2.21 m instead of 1.16 m).
**Input latency: 1 frame** on every device, every row, before and after (the input sent, the body moves on the next drawn frame).
Not explained, flagged: the FIRST possession after START read differently in two smoke runs, whichever device went first (touch first:
166° on screen, 2 frames; the keys first: the same), and every later possession read as above. Touch reads by screen direction in both
builds, so it is not this change; the probe now plays one unrecorded warm-up possession first. Whether a real player's first possession
after the tip feels different was not looked into.

**Secondary (the brief's "only if cheap"): can a better flick reader lift the 93.7 % flick-intent rate to 95 %? No — finding, nothing
changed.** The audit's thumb model aims each flick with a ±12° Gaussian error and the eight meant directions are equally likely. With
only the flick's direction to go on, the best possible reader picks the nearest of the eight directions (equal 45° slices): it reads
the meant one **93.92 %** of the time (the chance the aim error stays inside ±22.5°). No classifier can beat that, because a reader that
widens one slice narrows its neighbour by the same angle. The shipped `dir8Of` slices (49.6° for left / right / up / down, 40.4° for the
diagonals, `DIAG_MIN` 0.42) give **93.45 %**; equal slices would add **+0.47 points** and still be short of 95 %. The measured 93.7 % is
already at the ceiling within the probe's sampling noise. To reach 95 % something outside the reader must change: a steadier aim
(±10° → 97.6 %), fewer flick directions (4-way: 99.98 %), or slices weighted by how often each move is really thrown (needs play data).
Each is a move-map or feel decision for the owner. `DIAG_MIN` also governs a pad's flicks, so it was not touched.

**Nothing else changed, with the knob at its old value (0)** — the same rig, before = `7fae03b0`:
- **Every device, every stick above** (upright, `right-runs-right` at `hoops.retreatScreenReadPad` 0 vs the before build): the hero's
  position, facing and the camera match **exactly, frame for frame**, on all 12 rows (touch, keys, pad × right, left, right + turbo, down).
- **Jog, sprint, cut, reverse, each with its stop** (`move-feel/feel-ext.mjs`, the stick the rig sends): the hero's path and facing
  match exactly (≤ 0.3 mm, the rig's own repeat noise), the clips and the animation states change on the same frames, and the feet, the
  camera and the pop counts match a before run to ≤ 1 mm / 14 mm / the same count.
- Caught on the way, flagged as the rig's noise and not this change: one of the two knob-0 runs came out with the hero's feet up to 10.5 cm
  off the before run from the first recorded frame (the path identical, one fewer pop in the sprint). Repeated, the same build and setting
  matched the before run to ≤ 1 mm; a bundle with only the new catalogue row (no code change) landed on the same off pose once. Seven runs
  of these four tests: five on one pose phase, two on the other, regardless of the build.
- **Input latency: 1 frame** on every device and every row, before, after and at 0.

## watchers, 2026-12-05 (owner card 2026-12-05 02:39 UTC: "People watching around the 1v1 and 3v3 courts" → "Yes, add watchers"; the crowd reactions "Keep")

Group "Art · courts". Three NEW knobs; `art.courtWatchers` 0 builds nothing at all (the courts exactly as before, held by a test:
no mesh, material, texture, observer or listener is added). Mounted from the courts' shared visual mount (`court/mount/hoopsCourt.ts`);
no mode file changed. Code: `lib/babylon/visual/crowd/courtWatchers.ts`.

- `art.courtWatchers` **1, new** (`COURT_WATCHERS`): a handful of people on their feet round the 1v1 and 3v3 courts — not stands (the
  owner removed those on 2026-09-05: the dark stepped stand read as a black bar behind the hoop). Where, in the modes' own frame (rim at
  z −0.6): twos at the FAR (−x) sideline (1v1 x −9.8…−10.4, 2.4 m and more outside the line; 3v3 x −10.7…−11.2, outside the cage's wire),
  and the two baseline corners (|x| 6.1–7.4, z −3.7…−4.5: a board's width and more off the backboard, never over it). Nobody on the
  +x sideline the high view stands off, nobody at the near (+z) end, nobody on the court, every spot ≥ 2.2 m from every location's trees.
  Orbit (its court floats in space): none (`assumption:`). New look numbers: the twenty spots (`WATCHER_SPOTS`), the play's middle they
  face (0, 4.5) and each one's own turn (±0.25 rad).
- `art.courtWatchersDesktop` **8, new** (`COURT_WATCHERS_DESKTOP`; the art plan's bar ≥ 8) and `art.courtWatchersPhone` **4, new**
  (`COURT_WATCHERS_PHONE`; the bar ≥ 3, the Venice answer 4–6). A phone takes the first four spots (a pair by the key, the far corner,
  the far sideline's middle).
- **The bodies:** the crowd's own five spectators baked into the vertex-animation crowd (`crowdBake`), one thin-instanced block (one
  draw, one active mesh) per watcher, **real 3D on a phone too** (the owner's Venice answer, 2026-11-18: "not cut-outs"); the bake loads
  only as many bodies as there are watchers (a phone: four). Each watcher is out of the shadow map, the ink, the glow and the mirror
  (crowdStands' quarantine), never pickable, never a collider. On a phone in 1v1 / 3v3 the bodies' one base-colour map uploads at 512²
  (`phoneTextureCap` PHONE_FAR_PROP_FILES; it was 1024², which read 173 of the 3v3 row's 174 MB).
- **The plays:** the same eight reactions as the stands (`art.crowdReactions`): the Game-Breaker meter's reports, named (a dunk, a block, a
  make) and the mic's calls through crowdLife's registry ('game.make', 'game.dunk', 'game.block', 'game.win' …); the end of the game
  brings them up applauding. Limit (art phase 6, unchanged): the bodies' arms are not skinned to clap, so a reaction is the body's
  posture, bob and legs.
- **The lens guard** (new numbers): a watcher whose body (0.45 m × 2.0 m) is between the active camera and what it looks at, or with the
  camera inside 2.2 m of it, is put away until the view is clear again (0.4 m of hysteresis) — for the replays' low and side angles, the
  player shot and the follow camera a player can switch to. Measured in the test: the high view (1v1, and 3v3's team view) from every eye
  it can truck or pull to never has a 2 m body off the lines between it and any point of the court (it looks down ≥ 27°), and the
  broadcast intro (crane, player shot, the clean kickoff cut) passes no watcher from any spawn; a control places one on the court and one
  between the player shot and the player and both are seen.
- `art.courtWatchersPhoneBodies` **2, new** (`COURT_WATCHERS_PHONE_BODIES`, perf number): on a phone the four watchers wear two of the
  bodies, alternating spot by spot, and each body's watchers are one block — two draws, two active meshes. The first measure, a block each
  (four draws), put 3v3's sideways worst frame at **208 of 208**; two blocks hold it at 206. 4 = a body each on a phone too.

**The phone rows** (`_perf-sweep.mts` as the rows are measured: the esbuild zone page, SEED 7, RASTER 4, 6 game s, THROTTLE 4,
`?perf=off`; `scripts/probes/phase1-close/run.sh` on :3965; worst frame of **3 runs a side**, before = `?feel={"art.courtWatchers":0}`):

| Row (budget draws / meshes / MB / particles) | upright: before → after | sideways: before → after | bodies |
|---|---|---|---|
| `onevone` (202 / 83 / 256 / 12) | 94 / 46 / 130 / 0 → 95 / 47 / 132 / 0 | 105 / 57 / 130 / 0 → 107 / 59 / 132 / 0 | 4 → 4 |
| `threevthree` (208 / 98 / 174 / 12) | 184 / 76 / 166 / 0 → 186 / 77 / 168 / 0 | 204 / 84 / 166 / 0 → **206** / 86 / 168 / 0 | 8 → 8 |

Every number inside its row both ways. The watchers cost +2 draws, +1–2 active meshes and +2 MB (the 512² map and two vertex-animation
textures). **3v3 sideways keeps 2 draws of headroom** (phase1-close once read 206 there without the watchers, so a bad run could read 208:
still inside). The people counter (`skinnedBodies`) does not count a baked crowd (2026-12-03), so bodies do not move. Run-to-run spread
on the 1v1 is ±10 draws (before 84 / 84 / 94 upright). Found on the way, not changed: the GPU holds the vertex-animation textures as
float32 (4× what every counter prices: ~0.7 MB real for two bodies), and the crowd's first body loads its four maps before three are
dropped (on a phone, at 512², a moment of +4 MB while the watchers build, ~20 frames into play) — the sweep's single texture read sees
neither.
`scripts/hoops-phone-budget-tests.ts` now models the watchers in the 1v1 and 3v3 ledgers (draws, meshes and maps from code).

**3v3 (and 1v1) gameplay untouched.** No mode file changed; the module imports no rule, mode, hoops or AI code and writes nothing but its
own blocks' visibility (`courtWatchers.test.ts` "presentation only", source-level); the crowd it builds is never pickable, never a
collider, never a shadow caster. The test suites of both modes pass unchanged.

**Pictures** (`scripts/probes/watchers/watcher-shots.mjs` on the hoops-gap dev rig, Venice, desktop 1280×720, phone 390×844 DPR 3; left =
before; different moments of play, so the players differ; lane scratch `watchers/evidence/`): `<onevone|threevthree>-<desktop|phone>-game-sbs.jpg`
(the game's own camera), `-side-sbs.jpg` (across the court from the near sideline), `-strip-dunk.jpg` (a staged dunk reaction, the game
clock stepped 0.4 s a frame, frame 1 before the call).

## budgets, 2026-12-05 (owner card 02:39 UTC, closing Phase 1 "Basketball smooth on phones": p1-3pt-splash and p1-tighten; no game code changed)

Group "Hoops · phone budget". Only `lib/babylon/config/mobileBudget.json` changed: the four hoops rows' measured values and five
budgets. Nothing on screen changes. No feel number, knob, dependency or deploy file.

**The four rows, 3 runs upright and 3 sideways** (`scripts/probes/phase1-close/run.sh sweep` on the release at `7fae03b0`, as shipped,
SEED 7, RASTER 4, 6 game s, `?perf=off`; one gate hold a profile; the worst frame of each run, upright | sideways):

| Row | Draws | Active meshes | Bodies | Texture MB | Particles |
|---|---|---|---|---|---|
| onevone | 94 / 94 / 84 \| 105 / 105 / 95 | 46 / 46 / 44 \| 57 / 57 / 51 | 4 | 130 | 0 |
| threevthree | 184 / 183 / 184 \| 204 / 204 / 184 | 71 / 76 / 71 \| 84 / 84 / 71 | 8 | 166 | 0 |
| dunk | 80 / 80 / 82 \| 129 ×3 | 57 ×3 \| 76 ×3 | 7 | 201 | 4 ×6 |
| threepoint | 147 ×3 \| 235 / 238 / 235 | 69 ×3 \| 97 / 99 / 97 | 8 | 160 | 0 / 18 / 0 \| 0 / 18 / 0 |

The rig is seeded and on the game clock, so most readings repeat; 3v3 sideways read 204 / 84 in two runs and 184 / 71 in one (where the
worst frame falls), and the 3-Point's 18 is a make's net splash when a make lands inside the 6 s window (2 of 6 runs).

**Old limit → measured worst → new limit** (new = ceil(measured × 1.2) where that is below the old limit; otherwise unchanged):

| Row | Draws | Active meshes | Texture MB | Particles |
|---|---|---|---|---|
| onevone | 202 → 105 → **126** | 83 → 57 → **69** | 256 → 130 → **156** | 12 → 0 → 12 (kept: a make's splash is 18, finding) |
| threevthree | 208 → 204 → 208 | 98 → 84 → 98 | 174 → 166 → 174 | 12 → 0 → 12 (kept: as 1v1) |
| dunk | 173 → 129 → **155** | 81 → 76 → 81 | 220 → 201 → 220 | 12 → 4 → 12 (kept: the phone ceiling is 8) |
| threepoint | 264 → 238 → 264 | 103 → 99 → 103 | 173 → 160 → 173 | **0 → 93 → 118** (the owner's raise) |

Bodies are unchanged (re-derived from people counts on 2026-12-04: 5 / 10 / 9 / 10 against 4 / 8 / 7 / 8).

- **1v1 and 3v3 with the sideline watchers.** Lane watchers is adding watchers to both courts. The brief's allowance was +15 draws / +10
  meshes over today's worst; 1v1's +20 % (126 / 69) is above that (120 / 67), so the +20 % stands. Lane watchers' own early 3v3 run read
  208 draws / 88 meshes / 173 MB sideways against this lane's 204 / 84 / 166 (+4 / +4 / +7 MB): inside 3v3's unchanged 208 / 98 / 174, at
  the draws limit. **The coordinator re-checks 1v1 and 3v3 after watchers lands.**
- **3-Point's particles: what a phone shows.** `scripts/probes/phase1-close/particles.mts` JOB=census, the same page and profile sideways,
  20–24 game s, THROTTLE 1 (live particles run on the game clock; the throttle only slows the box), three seeds:

  | Seed | Game s | Worst frame | What was live |
  |---|---|---|---|
  | 7 | 20 | 41 at 17.7 s | the hot hand's ball trail 23 + the net splash 18 |
  | 11 | 24 | **93** at 17.6 s | the trail 23 + the splash 18 + the mode's sparks 20 + the rim's money sparks 32 (a money ball) |
  | 13 | 24 | 41 at 10.2 s | the trail 23 + the splash 18 |

  An ordinary make is 18; a make on a hot hand 41; a money-ball make 93. The rim flame of a hand on fire is 5 at its first level (seen) and
  at most 25 at the second on a phone (`hoopsLook.flameRate`: 35 a second × the 0.7 s longest life; not seen in these runs). The row's
  measured particles is written as 93 and its budget **118** = 93 + 25, so the whole shipped look is covered. `assumption:` a money make
  and a hand on fire at the same moment is the worst case. 118 is 8 % of the 1,500 phone ceiling.
- **The Dunk's particles (13–14 in art-courts' report): gone.** 4 in all six runs, the ball trail alone. art-courts measured on its own
  base (`2b4bf756`), which did not have phase1-close's warm-burst clear (`perf.dunkWarmClear`, merged after it); on today's release the
  shader-warm bursts are cleared. Nothing to find, nothing raised.
- **1v1 and 3v3 particles: a finding.** Both rows read 0 because no make lands inside the 6 s window, but both modes burst the net
  (18) on a make and have no phone ceiling, so a longer run would read 18 or more against the rows' 12: the same stale limit 3-Point had.
  Not lowered to 0 (that would fail on every make) and not raised (the owner's call).

## env-sanctuary, 2026-12-05 (owner 2026-12-05: "The models and the environments still need big updates … the sanctuary" → "Worlds first", "Build now + owner's art agent"; group "Art · Sanctuary")

Five NEW knobs, all shipped **1**; each 0 is the garden exactly as before, and with all five at 0 nothing of the pass is built
(`lib/sanctuary/art/gardenArt.ts` returns null). Look and sound only: no creature, walk path, collider, trigger, camera or tuned feel
number changes (`lib/sanctuary/art/plan.test.ts` holds the garden's walk rules to the base's hash, `65de80cb`).

- `art.sanctuaryLight` **1, new** (`lib/sanctuary/art/knobs.ts` `SANCTUARY_ART_LIGHT`): the sun moves to 50° up, 35° right of north
  (ahead-right from the gate), warm `#fff0d6` at **2.35** (was the daylight mood's white at 2.6, 30° off the vertical); the hemisphere
  `#dcebf7` / `#6d7a4a` at **0.95** (was `#cfe8ff` / `#5a5a52` at 0.85); the haze in the sky's horizon colour `#aabbd2`, half gone at
  **140 m** (was the daylight haze, half at ~296 m); a CC0 sky dome (Poly Haven "Kloofendal 48d Partly Cloudy", its sun turned to where
  the light comes from) in place of the "park" backdrop's beach-and-pier photograph (hidden while on); soft warm beams leaning from the
  sun through the three fruit trees north of the plaza (desktop and TV only, 3; one draw, additive, alpha 0.08–0.14 breathing; none on a
  phone: fill rate). New look
  numbers, all in `GARDEN_LIGHT`.
- `art.sanctuaryGround` **1, new**: CC0 PBR lawn (KTX2, 1024²) over a new land mesh that is flat at 0 wherever the garden is and rolls up
  into hills past the fence (the old 80 m ground plane is hidden while on), with a slow two-green variation in the shader so the tile
  never shows; worn paths (one soft-edged strip) from the gate to the deck and from the plaza to the pond, court, sand and climb; cobbles
  on the plaza; mossy stone on the plaza's and pond's rims and the climb ledges; planks on the shelter's posts and roof (the roof keeps
  its placeholder red) and a 3 cm deck under it; clear PBR water with a moving surface over a dark bed. Desktop and TV: PBR with the
  normal maps and the lawn's variation. **A phone: the same colour maps on StandardMaterial, no normal maps, no lawn noise** (the first
  phone measure read the PBR ground's fill cost on every pixel below the horizon; see the table below).
- `art.sanctuaryDressing` **1, new**: grass tufts (desktop 900 / phone 200) and flower beds (220 / 70 spots, three heads each, six colours)
  on open walkable grass only; reeds (64 / 28), stones and a spring in the pond (not walkable); lanterns under the shelter's east and west eaves at
  2.55 m; boulders (36 / 16) and a ring of kit trees (150 / 70) on the hills; the old tree past the north fence (the placeholder for the
  art agent's landmark). The kit's mint-teal trees in the garden take natural greens. The four flat flower-blob meshes are hidden while on.
- `art.sanctuaryLife` **1, new**: one breeze in the vertex shader through the tufts, flowers, reeds, the kit trees and the old tree's
  crown; butterflies (12 / 6) over the flower beds; glints rising from the crystals and motes over the plaza and pond (42 / 18); rings on
  the pond and at the spring's foot (6); the spring running; lanterns stirring; birds wheeling far off (5 / 3). Each kind is one draw;
  none of it is a particle system.
- `art.sanctuarySound` **1, new**: the garden asks `SoundKit` for its existing "wind" bed at load, so the harness no longer starts the
  stadium murmur it gives every daylight mode. Birdsong needs CC0 recordings and a garden bed: next (PLAN-ART-10PHASE "The Sanctuary").

Assets: 13 KTX2 maps in `public/textures/sanctuary/` (10.6 MB on disk; `CREDITS.md` there; built by `scripts/art/sanctuary-textures.mts`,
`--check` verifies them). No new dependency (the declared `ktx2-encoder` was used from a scratch copy: this machine's shared
`node_modules` lacks it; `KTX2_ENCODER=` points the script at a copy).

### Measured, before → after (phone tier, the garden's own rig; base `ff02ad0f` vs the lane)

`scripts/probes/env-sanctuary/garden-art.mts JOB=budget`: the real garden through `runMode` (esbuild static bundle), 390 × 844
upright and 844 × 390 sideways, DPR 3, touch, the mobile tier, SwiftShader, CPU × 4 through the load; per run the worst frame over a
20 s walk (plaza, north, pond, court legs); "before" = every `art.sanctuary*` knob at 0 in the same browser, runs interleaved; worst of
3 runs a side. **There is no `sanctuary` row in `lib/babylon/config/mobileBudget.json`** (none was added: the brief forbids editing
the limits); the bars are the Adventure's phone budget the garden has always been measured against (450 draws, 300 active meshes,
`docs/ADVENTURE-PLAN.md`) and the table's ceiling (600 / 400 / 16 bodies / 256 MB / 1,500 particles).

| Profile | Draws (worst) | Active meshes | Texture MB (RGBA8 basis; at the GPU's rate) | Particles | Skinned bodies | Frame p95 (3 runs) | Time to move |
|---|---|---|---|---|---|---|---|
| upright, before | 284 | 92 | 43.1 (43.1) | 0 | 1 | 1.53–1.75 s | 31.4–32.3 s |
| upright, after | **308** | **107** | **80.8 (48.9)** | 0 | 1 | 1.95–2.07 s | 36.4–40.9 s |
| sideways, before | 333 | 145 | 43.1 (43.1) | 0 | 1 | 1.65–2.00 s | 34.8–35.9 s |
| sideways, after | **363** | **164** | **80.8 (48.9)** | 0 | 1 | 2.15–2.65 s | 39.2–43.7 s |

Every number stays inside the 450 / 300 bar and the table's ceiling. The texture rise is the 13 KTX2 maps counted as if uncompressed
(the rows' basis); at their real GPU rate the garden's maps rose 5.8 MB. The draws vary a lot run to run even before (241–336 sideways:
which creatures are in view). SwiftShader frame times are the rig's, not a phone's; the comparison is the point. **Finding, acted on:**
the first phone round drew the ground with PBR and read the frame p50 at 0.75–1.3 s against 0.06–0.08 s before (upright); phones
now draw the garden's surfaces on StandardMaterial with no lawn noise and no light shafts, and the gap is ~+20 % on p95 (above).
**Open for the owner's eye:** on StandardMaterial the phone's lawn reads drier (olive) than the desktop's PBR green, even with its own
tint (`phoneTint` `#9fdc6e`); the next step is a pre-tinted 512² phone lawn map. **Open for the owner's phone:** time to move rises ~5–8 s on the rig (the maps and the far trees' kit load); a real device decodes
KTX2 natively and should pay less. Not measured on a device.

Desktop (1280 × 720, one load each): texture 119.8 → 189.5 MB on the RGBA8 basis (133.7 at the GPU rate), against the desktop
monitor's 512 MB.

Same-frame proof (`JOB=shots`, the frozen frame rendered ON, OFF, ON through `window.__FEL_ART_SANCTUARY__.set`): OFF → ON changes
97–99 % of the pixels; ON → ON again differs by a mean of 0.01–0.16 of 255 on 0.04–0.6 % of the pixels (the lantern and wing buffers
re-uploaded), so the switch restores the garden before. Pictures (left = before, right = after), desktop and phone at four spots:
the scratchpad's `env-sanctuary/evidence/`.

Tests: `lib/sanctuary/art/plan.test.ts` (7: the walk rules' hash, ground cover only on open walkable grass, nothing tall where a body
walks, the land flat under the garden, the paths' routes, fixed placement, phones fewer), one in `knobs.test.ts`.
## flick-slices, 2026-12-05 (owner card, 21:00 UTC: "Flick moves: the 95% target can't be reached by reading flicks better" → "Accept ~94% (equalise the slices for +0.5)"; group "Hoops · touch")

The 95 % flick-intent target is retired and ~94 % accepted (docs/OWNER-DECISIONS.md, same date). What was built: a TOUCH dribble flick
(1v1 and 3v3) is read with eight equal 45° slices, the nearest of the eight ways. One NEW knob, shipped ON, pinned in
`lib/feel-panel/knobs.test.ts`:

| Knob | Shipped | What it does (0 = before) |
|---|---|---|
| `touch.flickEqualSlices` | **1** | A touch flick's eight ways are cut at sin 22.5° (`StickHandle.DIAG_MIN_EQUAL` 0.3827): every way 45°. 0 = the stick's old cut (`DIAG_MIN` 0.42): 49.7° for left / right / up / down, 40.3° for the diagonals. **A controller and the keyboard keep the old cut whatever this says** |

How: `DIAG_MIN` (0.42) is **unchanged**, so a pad's and the keys' flicks are exactly what they were. The modes tell the dribble stick's
reader which device sent each sample (`PressLatency.pressDevice`, the same read `hoops.retreatScreenRead` uses); a touch sample sets the
reader's threshold to `StickHandle.flickDiagMin(true)`, and the flick carries that threshold to the move map (`stickMoveFor`). A pad's
flick carries nothing new (the same object as before, field for field). No timing, ring or window changed: the flick ring 0.72, the
0.16 s window, the zone's 40 px are as they were. **No tuned number moved**; the only new number is the slice edge for touch,
24.8° → 22.5° off an axis (from → to, flagged).

**Measured: flicks meant** (`scripts/probes/console-1v1/touch-flick.mts`, the audit's model and the shipped floating zone: the thumb
lands with a 2 mm Gaussian error, flicks 7.4 mm in 80 ms at 60 Hz, aimed with a ±12° Gaussian error, the eight ways equally likely;
**50 000 flicks a way, seed 7, the same thumbs before and after**; before = `SLICES=old`, which matched the `ff02ad0f` tree's own probe
to the decimal on every cell of a 2 000-a-way run):

| | Before (old slices) | After (equal slices) | Ceiling for any eight-way reader |
|---|---|---|---|
| **Flicks meant, 2 mm landing, 7.4 mm flick, ±12°** | **93.40 %** | **93.91 %** (+0.51) | 93.92 % |
| the nine landing × flick cells (1–3 mm × 5–10 mm) | 93.4–93.5 % | 93.9–94.0 % | |
| ±10° aim / ±8° aim | 97.2 % / 99.3 % | 97.6 % / 99.5 % | |
| no move at all; a move thrown by a resting thumb | 0 % / 0 % | 0 % / 0 % | |

**Per move** (the same run; the move each way throws with the ball in the right hand, standing, guarded: `stickMoveFor`; the left hand
mirrors it). "Hit" is the share of that way's flicks that threw it; the next two columns are where the misses went:

| Flick | Move | Hit before | Hit after | Change | Misses went to (before → after) |
|---|---|---|---|---|---|
| right (toward) | hesi | 96.12 % | 93.92 % | **−2.20** | size-up 2.05 → 3.14, step-back toward 1.83 → 2.94 |
| left (away) | between the legs | 96.07 % | 93.86 % | **−2.21** | crossover 1.96 → 3.11, behind the back 1.98 → 3.03 |
| up | in and out | 96.19 % | 93.96 % | **−2.23** | crossover 1.91 → 3.01, size-up 1.90 → 3.03 |
| down | step-back (away) | 96.17 % | 94.00 % | **−2.17** | behind the back 1.95 → 3.01, step-back toward 1.88 → 3.00 |
| up-left (up-away) | crossover | 90.55 % | 93.87 % | +3.32 | in and out 4.89 → 3.14, between the legs 4.56 → 2.99 |
| down-left (down-away) | behind the back (set with room: the BTB slide) | 90.67 % | 93.92 % | +3.25 | between the legs 4.70 → 3.07, step-back 4.62 → 3.01 |
| up-right (up-toward) | size-up | 90.73 % | 93.96 % | +3.23 | in and out 4.69 → 3.07, hesi 4.58 → 2.98 |
| down-right (down-toward) | step-back toward the ball | 90.66 % | 93.77 % | +3.11 | hesi 4.71 → 3.12, step-back 4.63 → 3.12 |

**Flagged: four moves' own hit-rate drops, by about 2.2 points each** — the hesi, the between-the-legs, the in-and-out and the step-back
(the four straight flicks) go from ~96.1 % to ~93.9 %; the four diagonal moves (the crossover, the behind-the-back, the size-up, the
step-back toward) go from ~90.7 % to ~93.9 %. That is what equal slices mean: the straight flicks had the wider slices (49.7°) and gave
2.3° each side to the diagonals. After it every move lands within 0.25 points of the others; before, the crossover was the worst read
(90.6 %: about one in ten went to the in-and-out or the between-the-legs). No flick lands further than one way
over, before or after. `touch.flickEqualSlices` 0 gives the old cut back on the panel.

**On the real 1v1** (`scripts/probes/flick-slices/flick-devices.mjs` in the hoops-gap rig: the dev bundle, the deterministic 1/60 s clock,
seed 7, upright 195 × 422, the rival parked (`QS=dummy=1`). Each flick resets the possession at the check, then throws ONE right-stick
flick through one device's own path — **touch** from inside a pointer event (as the dribble zone sends it), the **pad** as a
standard-mapping gamepad's right stick the bus polls, the **keys** as real key events (`;` and `.`) — and reads the mode's own
`[1V1-STICK] flick <way> → <move>` line. Before = the `ff02ad0f` tree; knob 0 = this lane with `touch.flickEqualSlices` 0.
Angles in stick space, 0° = right, 90° = down; 23.5° off an axis is inside the band that changes):

| Device | Flick | Before | After (shipped) | After, knob 0 |
|---|---|---|---|---|
| touch | 0° | hesi | hesi | hesi |
| touch | **23.5°** (right, a little down) | hesi | **step-back toward** (down-right) | hesi |
| touch | **−23.5°** (right, a little up) | hesi | **size-up** (up-right) | hesi |
| touch | **113.5°** (down, a little left) | step-back | **behind the back** (the BTB slide: set, with room) | step-back |
| touch | 25.5° / 45° | step-back toward | step-back toward | step-back toward |
| **pad** | 0°, 23.5°, −23.5°, 113.5°, 25.5°, 45° | hesi, hesi, hesi, step-back, step-back toward ×2 | **the same, every row** | the same |
| **keys** | `;` (right), `.` (down-right) | hesi, step-back toward | **the same** | the same |

**Input latency unchanged:** on every row of every build the mode's move line lands in the same frame relative to the flick (the move
is taken on the next game frame: frame +0 or +1 by the rig's counter, the same number before and after on each row; the +1 rows are
the first flick of each run, in every build). The touch flick still fires on the sample that crosses the ring (the reader's timing, the
0.72 ring and the 0.16 s window are untouched).

**Nothing else changed:** `dir8Of` with no third argument is `dir8Of` with `DIAG_MIN` at every 0.1° (`StickHandle.flickSlices.test.ts`);
a pad's reader emits exactly the gesture object it did before (no new field); a gesture without the new field reads `DIAG_MIN`'s slices
in `stickMoveFor`, so every hand-built test flick, the body (`src: 'body'`), Controller Link and the keys read as before. Only the 1v1
and 3v3 dribble stick sets the threshold; no other mode reads this reader. **No existing test was changed or relaxed**: the tests that pin
the old cut (`StickHandle.test.ts`'s `dir8Of(1, 0.2)` row, `hoopsBraceCue.test.ts`'s sixteen-way sweep) call `dir8Of` without the new
argument, which is still the old cut. New: `lib/babylon/core/StickHandle.flickSlices.test.ts` (14 tests) and one knob pin in
`lib/feel-panel/knobs.test.ts`. 3v3 has the same one line as 1v1; it was measured headless (the shared reader), not in the rig.

Re-run: `N=50000 KINDS=zone FLICKS=30,45,60 CONF=1 ANGS=8,10,12 SLICES=old|equal npx tsx scripts/probes/console-1v1/touch-flick.mts`;
`gate-run.sh 890 scripts/probes/hoops-gap/run-set.sh <site> <out> "onevone ext EXT=$PWD/scripts/probes/flick-slices/flick-devices.mjs
TAG=x QS=dummy=1 VIEW=195x422 FS_DEVICES=touch,pad,key"` (FS_FULL=1: every centre and ±22 / ±23.5 / ±25.5° round every axis; the rig
draws about two frames a second, so the default is the six angles that tell).

## anim-polish, 2026-12-08 (owner 2026-12-07, the hoops players' top fix "Animation polish": "Feet stay planted (no sliding), head and eyes follow the ball, hands lock onto the ball, smoother blends between moves, jersey and hair bounce"; group "Anim · polish")

One new layer, `lib/babylon/anim/animPolish.ts`, mounted last on every hoops body (1v1 both bodies, 3v3 all six, the Dunk's dunker,
3-Point's shooter; the kit hero and the Forge rivals: the shared 22-bone rig, GATE 0 in `animPolish.rig.test.ts`). **Drawn only**: it writes
just before the camera draws and, right after the draw, puts back every rotation it wrote AND every cached world matrix under them, so
nothing the game reads between frames (a hand at a release, a foot, the ball) is touched. It never moves the ball and never touches an
arm the ball hangs from. Every knob at 0 = the drawn pose as before, to the bit (measured: base vs knobs 0, bones included).

| Knob | Default | 0 = | What it does |
|---|---|---|---|
| `anim.polishFootLock` | **1** | the feet as before | A foot two frames on the floor (within 3 cm of its standing height, not rising, not swinging forward) is locked where it touched down (two-bone leg IK, the knee in its own plane, the foot's turn kept) until the clip lifts it, carries it `anim.polishLockDriftM` 0.16 m away or out of the leg's reach; then it catches up IN THE AIR over `anim.polishCatchSec` 0.12 s (it leaves the floor first, lifted up to 7 cm, then comes down where the clip has it). A still body's feet stay footGlide's. |
| `anim.polishLook` | **1** | as before | A defender's head turns the rest of the way to the chest of the man he guards (1v1: the man; 3v3: the defender nearest the ball carrier), every head to the ball once it is loose or in flight; capped at `anim.polishLookYawDeg` 75° off the chest and 40° up / down, critically damped over `anim.polishLookSec` 0.1 s; the eyes (art-p1's eye meshes) are handed the same point. The man with the ball keeps the posture layer's own read (HoopsLook: the defender, the rim). |
| `anim.polishHandBall` | **1** | as before | The dribble hand's palm meets the ball at the top of the bounce; while one hand holds it the free hand goes onto its side (gather, set, layup, a catch); a 3v3 pass's receiver reaches for it. Within `anim.polishHandReachM` 0.2 m of the palm, eased in 0.06 s / out 0.1 s, the wrist's pull moving at most 3 cm a frame. |
| `anim.polishBlend` | **1** | as before | An upper-body bone (spine, neck, head, arms) that jumps in one frame (≥ 600 °/s and ≥ 3.5× its own pace over the last 6 frames: the rig's pop test) turns there at `anim.polishBlendDegS` 720 °/s instead; a bone moving fast at its own pace is left alone. The legs are the foot layers'. |
| `anim.polishPhone` | 3 | nothing on a phone | What a phone runs: 1 the feet, 2 + the hands, 3 + the head and the snap easing. The eye meshes never get the look's point on a phone. |

Every number above is new (flagged). No tuned number changed: no speed, timer, window, clip rate, hitbox or contact.

### Measured on the 1v1 rig (hoops-gap `drive.mjs`, `ext` scenario `scripts/probes/anim-polish/polish-ext.mjs`, seed 7, PRO)

The same scripted inputs on the same frames, every polish knob at 0 ("before") and the shipped defaults ("after"), the shipped build on
release `cb116b2b`, read by `scripts/probes/anim-polish/analyze.mjs`. STANCE SLIDE = the lower foot within 3 cm of the floor (footGlide's
own stance read), its travel, cm/s; PALM GAP = the palm (wrist + 8 cm along the forearm) to the ball's surface at the top of each dribble,
cm (negative = into the ball); HEAD = the head's forward (as drawn) off the direction to the guarded man's chest, deg, p50; POPS = the
rig's pop test (severe ≥ 3000 °/s in brackets). (This pair started a hair apart, the hero's ball 0.4 mm on frame 1: the rig's start-state
noise below; each segment resets the bodies, so the segments line up.)

| Segment | Hero stance slide | Rival stance slide | Dribble-top palm gap | Hero head off his man | Rival head off his man | Pops hero |
|---|---|---|---|---|---|---|
| jog | 48.0 → **29.9** | 77.8 → 53.6 | 3.0 → **0.1** | — | 15.9 → **6.9** | 4 → 3 |
| stop from a jog | 7.7 → 7.7 | 70.6 → 57.3 | 4.2 → **−0.1** | — | 15.7 → 8.1 | 2 → 2 |
| sprint | 159.7 → 142.5 | 96.8 → 65.2 | 2.6 → **0.2** | — | 14.3 → 9.6 | 15 → 12 |
| stop from a sprint | 19.0 → 15.9 | 33.7 → 20.4 | 4.2 → 0.2 | — | 13.2 → 7.1 | 1 → 0 |
| cut | 59.3 → **35.0** | 74.5 → **41.8** | 3.4 → 0.4 | — | 25.7 → 11.8 | 13 → 11 |
| crossover from a jog | 89.7 → 62.0 | 69.4 → **29.4** | 4.7 → **0.0** | — | 48.6 → **15.9** | 12 → 15 |
| crossover standing | 26.5 → 24.1 | 63.0 → 52.3 | 1.8 → 0.6 | — | 46.9 → 17.7 | 0 → 2 |
| jumper | 17.8 → 17.8 | 44.0 → 31.9 | — | — | 25.7 → 7.5 | 2 → 2 |
| layup / dunk drive | 51.8 → 51.8 | 13.0 → 11.8 | 4.5 → 0.7 | 17.1 → 13.1 | 60.5 → **17.1** | 22 (5) → 10 (2) |
| defence, standing | 26.1 → 26.1 | 51.7 → **23.6** | — | 34.2 → **15.4** | — | 0 → 0 |
| defence, slide | 62.8 → 41.5 | 61.0 → 35.2 | — | 6.7 → 3.2 | — | 9 → 5 |
| defence, backpedal | 42.2 → **10.8** | 43.6 → 17.6 | — | 10.8 → 4.7 | — | 1 → 2 |
| **whole run** | | | | | | **101 (5) → 76 (3)**; rival 70 (4) → 69 (2) |

- A same-start pair on the lane's previous build (the snap easing on EVERY bone, legs included) read pops 87 (1) → 40 (0) hero and
  69 (5) → 38 (0) rival, but its cut went the wrong way (stance slide 66 → 102): easing the legs eased the fast leg turns footGlide makes
  when it lifts a skimming foot, and drew the skim up to 1.6 cm lower. **The shipped build keeps the easing off the legs**: the cut is
  59 → 35 above, and the leg pops stay the foot layers' own. The foot bench (`scripts/probes/anim-polish/foot-bench.mts`, 4.5 m/s, a 70°
  cut, the feet alone): stance slide run 25 → 4, cut 21.7 → 10, stop 22.8 → 11 cm/s, no new leg pops, max leg speed unchanged.
- **The sprint is not fixed — a finding.** At a full sprint the dribble-run clip's stride is slower than the body's pace: both feet spend
  most of a stride low and gliding (footGlide lifts them about 6 cm so they skim rather than scrape), so there is no stance long enough to
  plant. A planted sprint needs a faster stride (the clip's rate), and the dribble is stride-locked to it: that moves the ball. Not done
  under this lane's "only bone poses may change"; recommended next, with the owner's OK.
- **Hands at a held ball**: the free hand goes onto the ball whenever the clip brings it within 20 cm (the gather, the set). Through the
  layup's two-hand frames the clip's guide hand stays about 24 cm off the ball (measured), outside the reach, so nothing changes there: a
  finding for a wider `anim.polishHandReachM` (the owner's feel call) or the clip's guide hand.
- **Pops**: the shipped build 101 (5) → 76 (3) hero, 70 (4) → 69 (2) rival; most of the drop is the snap easing's, on the arms. An earlier build of the lane, before the hand's pull was rate-limited and shaped
  (`HandIK.shapeReach`), drew new severe arm pops where the dribble hand let go of a fast protect bounce: that is why the pull moves at
  most 3 cm a frame now.
- **Cost**: the layer's wall time on the rig (SwiftShader, the shared box, both bodies): 0.32 ms a frame mean, 0.4 p95 (one ~25 ms frame,
  the first: the bind-frame build, once). A phone is ~3–4× slower: about 1 ms a frame for 1v1's two bodies. No draw call, mesh,
  texture or particle is added: every `mobileBudget.json` hoops row is untouched (the budget counts those, not CPU). `anim.polishPhone` 1
  or 2 is there if a phone's 3v3 needs it.

### Parity: only the drawn bones change

`scripts/probes/anim-polish/parity.mjs` compares two runs frame for frame: every body's root (x y z, facing) and the ball; the game's
random draws inside each frame; the game log (the announcer's and the crowd voices' word picks left out: they come from wall-timed audio
decodes); the hero's tree state and held clip; every playing clip and its weight; the possessions.

- **Base (release, no layer) vs knobs 0**: seeds 7, 11, 17 — identical on every frame, **the drawn bones too**.
- **Knobs 0 / base vs knobs on**: seeds 7, 11, 13, 17, 23 and the polish scenario (2,375 frames) — roots, ball, random draws, log, states,
  clips and possessions identical on every frame; only the drawn bones differ. Seed 7 re-run on the shipped build against release
  `cb116b2b`: identical. Seed 13's draws made OUTSIDE a frame (an audio decode)
  landed a frame apart and totalled the same.
- **A rig finding**: the rig is not fully deterministic today. The same build, seed and config starts in one of a few poses at the go
  (the hero's ball 0.81969 / 0.81684 / 0.81286 m up on frame 1 for seed 7), and runs that start apart play different games.
  `parity.mjs` refuses such a pair (NOT COMPARABLE). Seed 17's first base and polish runs started apart twice; a third pair on the shipped build started together: base = knobs 0
  (bones too) and knobs 0 vs on identical in every game read, 1,184 frames.
- Found and fixed on the way (both would have changed the game): the layer forced the root's world matrix after the physics had moved it,
  which drew the held ball 2.9 mm off and diverged the game at frame 666; and a hand still easing out of a reach kept pulling the hand
  that had just caught the ball (5 cm for a frame). The layer now never forces a world matrix it does not write and puts back every cache
  it touched, and lets go of an arm the instant the ball hangs from it (`animPolish.rig.test.ts` pins both).
- Input latency: the layer reads no input and runs inside the draw; the 1-frame response is the game's and is unchanged.

### Not done here
- **Jersey and hair bounce**: the shared 22-bone rig has no hair or cloth bones, and the kit's jersey and hair are skinned to the spine and
  the head, so a spring has nothing to move short of a vertex shader on players-cc0's garments (their files). Left for after players-cc0
  lands; a hair / jersey bone or two in their new GLBs would let this layer spring them.
- 3v3, Dunk and 3-Point mount the layer (one line each) but were not re-measured on a rig in this pass (the unit and rig tests cover the
  mechanism; 1v1 is the parity proof the brief asked for).

## env-world1, 2026-12-05/07 (owner 2026-12-05: "The models and the environments still need big updates", worlds first: Story World 1; group "Art · Stonerise")

World 1 is **Stonerise** (the owner's name): Chapter 1's traversal world, five stone decks over voids from the first gate (z −600) to the
arena (z −110). Two NEW knobs, appended; each 0 = World 1 exactly as before (nothing built, nothing mounted). Values: 0 off, 1 desktop and
TV, 2 phones too. Code: `lib/babylon/adventure/world/art/stonerise.ts` (view) and `stonerisePlan.ts` (pure places and numbers, tested);
wiring in `AdventureMode.ts` (mount after the dressing, one update a frame, the props hook, the dispose, the camera's extra boxes).

- `art.world1` **2, new** (`stonerisePlan.ts` `ART_WORLD1`):
  - **Light and air.** As the camera crosses into World 1 (full south of z −112, none north of z −58: `stoneriseWeight`), the hemisphere
    goes to a sky `#d4e6ff` over a warm stone bounce `#a08a6a` at 0.95 (the daylight mood: `#cfe8ff` / `#5a5a52` / 0.85), the sun to a
    warm `#fff1dc` at 2.35 (was white at 2.6), the air to an EXP2 haze `#c9d8ea` at 0.0042 (daylight 0.0028; phones × 0.75). The sun's
    direction is not touched (the phone's cached shadow map stays baked). The hub keeps its own light, sky and haze (weight 0 there).
  - **Sky.** A CC0 photograph (Poly Haven, "Kloofendal 48d Partly Cloudy, Pure Sky") on a dome of its own (2048×1024 desktop, 1024×512
    phone, KTX2), our own haze-to-pale-blue gradient below the horizon (the islands float: there is no ground under them), level 1.18; the
    harness's dome (the Venice beach photograph World 1 wore) is put away while ours covers it.
  - **Cloud sea.** A drifting layer of painted cloud 34 m below the decks (desktop: a second at 58 m), fogged into the haze.
  - **Surfaces** (CC0 Poly Haven sets, KTX2; desktop 2048² colour + 1024² normal + ORM, phones 512² colour only): "Aerial Grass Rock" on
    the tops (7 m a tile, tint `#aab59c`, a 46 m value-noise variation through the detail map so the lanes do not repeat), "Cliff Side"
    down the islands' sides and the run-wall, "Castle Wall Slates" on the cover and the arena walls, "Grassy Cobblestone" for the paving.
  - **Dressing** (view only): a flagstone causeway 4.4 m wide down every lane and the field (soft edges), the arena's floor paved as an
    old court with worn rust-red lines (a light map multiplying the paving: white paint did not read on pale stone) and a stone-slab rim
    with an iron ring on each side wall (the wall is a solid piece), three tiers of stands outside each arena wall on a rock footing, an
    arch over the start, broken columns along every edge (~15 m apart), 22 lantern posts (the glow in the iron's atlas: no extra draw),
    banners on posts in the field and at the arena's mouth. Merged by material: stone 1 draw, iron + glow 1, paving + lines 1.
  - **Phones pay no more draws than before** (measured below). World 1's nature-kit props (thin instances, one draw per model part) are folded into static meshes
    by the kit's material name (13 parts → 6 draws); the dressing's coping caps and rail posts are folded into the art's stone and iron.
- `art.world1Life` **2, new** (`ART_WORLD1_LIFE`): the trees, bushes and grass sway (a vertex shader on the kit's materials: a crown
  ~18 cm, grass ~7 cm, scaled by the blend weight, so the hub's props stay still), the banners stir (±9°), 20 birds circle in four
  flocks over the drops (one draw), the cloud sea drifts, and on desktop/TV warm light motes (Glints, 70 max) drift round the party.
- **Tried and taken out:** floating rocks from the nature kit's rocks (pale low-poly shapes through the haze); they are item 7 of
  `docs/ART-BRIEF-WORLD1.md`.
- **Camera:** the story camera keeps out of the new stands, columns and arch through its existing clear-view rule (`venue.camClearView`),
  as it keeps out of the blocks and trees. No tuned number moved.
- **Paths and triggers:** unchanged. `stonerisePlan.test.ts` holds that World 1's spec (pieces, rails, walls, spawns, encounters, gates) is
  byte-identical after the plan reads it, every column, pier, lantern and banner post stands on the deck and clear of every spawn, monster,
  boss, rail, wall and block (the dressing's own `blockedBy` rule), the paving lies inside the decks, the rims hang off the side walls
  clear of the boss's ring, and the hub gets nothing.

**The same-frame A/B** (`scripts/probes/env-world1/w1-rig.mts` JOB=shots: the static story page, Chapter 1 resumed at b05-rail, the
party warped to six spots and faced north (the court spot east), the game camera settled, the frame frozen; then rendered with the art
on, off through its probe hook, on again): on vs on-again differ by 0.01–1.2 of 255 mean (0.0–2.0 % of pixels by more than 16: the
partner's own effects still running); on vs off 59–76 mean. With the knob at 0 the art is never mounted.

**The phone row `adventure-story`** (budget 86 draws / 52 meshes / 8 bodies / 120 MB / 80 particles). This lane's rig is stricter than
the one the row was measured with: after 8 s of play it warps the party through seven spots that between them see the whole world
(390×844 and 844×390, DPR 3, touch, CPU 4×, `?perf=off`, the backing cut 4×, every frame's real WebGL draws, active meshes and live
particles; texture MB by the sweep's formula). Off = `art.world1` 0 and `art.world1Life` 0 (World 1 as shipped today), on = as shipped
now, the same bundle, three runs each way:

| Row metric (budget) | upright, off → on (3 runs) | sideways, off → on (3 runs) | worst of all, off → on |
|---|---|---|---|
| draws (86) | 109 / 109 / 109 → 109 / 109 / 103 | 109 / 109 / 109 → 109 / 109 / 109 | 109 → 109 |
| active meshes (52) | 56 / 56 / 56 → 55 / 55 / 55 | 56 / 56 / 56 → 55 / 55 / 55 | 56 → 55 |
| particles (80) | 162 / 106 / 102 → 137 / 159 / 107 | 123 / 108 / 142 → 112 / 106 / 121 | 162 → 159 (all `speedLines`) |
| texture MB (120) | 25 → 35 | 25 → 35 | 25 → 35 |
| skinned bodies (8) | unchanged (no skeleton added) | unchanged | unchanged |

**Finding (not this lane's to fix):** on this whole-world sweep, World 1 *as shipped before this lane* already reads 109 draws and 56
active meshes, over the row's 86 / 52 (the row was measured at one spot in play), and 102–162 live particles, all of them `speedLines`
(the movement's own speed effect after a warp), over its 80. The art does not raise any of them. Texture
memory goes 25 → 35 MB on the sweep's formula, inside 120. The art adds no draw at the worst frame (the fold and the dome swap pay for the sky, the cloud sea, the paving, the stone, the iron, the banners and the birds) and one fewer active mesh. Skinned bodies: unchanged by construction (the art adds no skeleton).
`mobileBudget.json` is not changed.

Desktop texture memory on the rig (the sweep formula counts every map as 4 bytes a texel; a real desktop GPU keeps the KTX2 maps
compressed): 69 → 216 MB, inside the 512 MB desktop monitor.

Pictures (lane scratch `env-world1/evidence/`, left = before, right = after): `w1-<desktop|portrait|landscape>-<spot>-before-after.jpg`,
spots causeway, wall, field, arena, court, edge.


## env-venice, 2026-12-05/07 (art plan phase 7, "Venice: the hub and its courts at console grade"; owner 2026-12-05: "The models and the environments still need big updates … Venice"; group "Art · Venice")

Seven NEW knobs, all in `lib/adventure/venice/artVenice.ts` (mounted by one line in `VeniceHubMode.load`, fed its frame, disposed with the
hub). Each knob's 0 is the hub exactly as before: nothing built, nothing changed. Values: 0 off, 1 desktop and TV, 2 phones too.

- `art.veniceSea` **2, new** (`veniceSea.ts`): the sea as water. A PBR material plugin (OceanSurface's route): long swells from the west
  (22 m crests, 8.5 s), a chop of two scrolling noise octaves, crests breaking 48 m out and white water trailing each, the swash running up
  to ~5.5–6.5 m of sand and draining, a wet band behind it, foam lace in the shallows; the sun's glitter path on desktop and TV. One mesh
  (deep plane, a ramp under the sand's edge, a swash sheet 2 cm over the sand) replaces `venice_sea`: one draw for one, no texture.
- `art.veniceSun` **2, new**: the golden hour over the ocean. The hub's sun moves from the mood's ESE ~55° up to **WSW ~32° up** over the
  water (`SUN_LOOK.toward` (−0.78, 0.53, 0.34)), intensity **2.4 → 2.8**, colour **#ffb36b → #ffc48a**, the hemisphere **0.75 → 0.85**
  (a lower sun lights the ground less). The dome's painted sunset (`beach.jpg`, u 0.332) is turned to stand where the light comes from
  and held there (it drifted round the horizon), the sky plugin's glow and clouds aimed at it, the phone shadow cache re-baked. Hub only;
  the moods are not edited. All new look numbers.
- `art.veniceGround` **2, new**: sand, park concrete and bike path weathered in the shader (slow worn patches, damp/dry drifts, stains; no
  texture) on every tier; on desktop and TV the painted tiles give way to CC0 Poly Haven sets (`public/textures/venice/`, KTX2: colour
  ETC1S, normal UASTC, ARM ETC1S; sand_01 3 m, brushed_concrete_03 2.4 m with 4 m joints drawn in, asphalt_02 3 m), each photo tinted to
  the place (`GROUND_TINT`). Phones never load the photos.
- `art.venicePalmSway` **2, new**: the palm fronds (every copy, every LOD) sway in the sea wind: 0.32 m at the tips (`SWAY`), gusting, each
  palm on its own beat. A vertex plugin on the frond materials: no draw. The shadow map keeps the still fronds (a finding, small).
- `art.veniceProps` **1, new** (`veniceDressing.ts`): two lifeguard towers, ~30 striped umbrellas with towels, four bike racks with parked
  cruisers, four bins, two vendor carts — all outside the walkable rectangle (the rim), off the jetty, on dry sand; code-built, one mesh,
  one draw (+ its desktop shadow). Placeholders for the art brief's tower and furniture kit. Ships desktop/TV only: the phone row has no
  draw to spare.
- `art.veniceLocals` **1, new** (`veniceLocals.ts`): desktop and TV only — two strollers on the wet sand (1.3 m/s), a cyclist on a
  code-built cruiser on the bike path (5 m/s, the shipped `prop_bike_rider` pose, the wheels turning) and a skater on the east boardwalk
  (4 m/s, `prop_skate_rider` on a deck). Shipped NPC path and clips; no collider (outside the rim, or the jogger's bike path).
- `art.venicePier` **2, new**: the boat landing as carpentry (planks with gaps on stringers, round pilings, rails, a head lamp, a boat with
  a raked bow and cabin windows) — one mesh for the placeholder's one, vertex colour, every tier. Ring and walk-up untouched.

**Walks.** No walk, collider, walk-up ring, trigger or spawn moved: the art pass adds no world piece (`artVenice.test.ts` holds
`buildHubWorld().pieces` unchanged); every prop and local stands outside `v1Area` or on the jogger's path (tests hold each footprint).

**Same-frame A/B** (`scripts/probes/env-venice/shots.mjs`: the loop and the clocks frozen, the frame rendered with the art on, off, on):
the two "on" renders are identical (0 px) in 12 of 14 views (gate, pier, run, story; desktop, phone upright and sideways); the other two
(desktop and phone at the run, on a box at load 25) differ by at most 6/255 on 0.1 % of pixels, the first render catching a shader
still compiling (`ready: false`), not the switch.

**Phone row `venice_hub`** (`scripts/probes/env-venice/perf.sh`: the row's own profile — esbuild page, 390×844 / 844×390, DPR 3, mobile
tier, 4× CPU, SwiftShader, `?perf=off`, SEED 7, RASTER 4, 6 game s; worst frame):

| `venice_hub` phone row | Budget | Before (every Art · Venice knob 0) | After (as shipped) |
|---|---|---|---|
| draws, upright / sideways | 66 | 53 / 61 | 53 / 61 |
| active meshes, upright / sideways | 65 | 31 / 42 | 31 / 42 |
| texture MB | 88 | 84 | 84 |
| skinned bodies (people) | 2 | 1 | 1 |
| particles | 0 | 0 | 0 |

Three rounds, worst frame of each, the same on all three: round 1 (2026-12-06, both sides in the same session) and rounds 2 and 3
(2026-12-07/08, the final build, as shipped) all read 53 / 61 draws, 31 / 42 active meshes, 84 MB, 1 body, 0 particles. Inside every
budget, unchanged: the sea, the sun, the ground's weathering, the sway and the landing add no draw, no mesh and no texture on a phone;
the props and the locals are desktop and TV only. (The row's recorded 66 sideways draws, lane hub-budget 2026-12-02, read 61 on this
lane's page in every round; the row is not edited.)

Evidence (left = before, right = after, the same frozen frame): the lane's scratchpad `env-venice/evidence/`.


## fx-phone, 2026-12-05/07 (owner card 21:00 UTC: "Hold 18: trim hot-hand and money-ball effects on phones", and "1v1 and 3v3: raise to fit the splash, after a longer count")

Group "Hoops · phone budget". **`perf.threePointPhoneFxCap`** (new, ships **1**; 0 = today's phone look). Phone tier only: on desktop and
TV the knob is never read and nothing new is built.

**What a phone shows now in 3-Point** (the net splash, 18 particles, is the only particle effect left; everything else is light or a mesh):

| Moment | Before (phone) | After (phone, knob 1) |
|---|---|---|
| Any make | net splash 18 | net splash 18 (unchanged) |
| Hot hand (4+ makes in a row) | ball trail (≈ 23) on the flight | the flight's ball glows (its leather's emissive, `HOT_GLOW_HEX` #ff7a1a × `HOT_GLOW_K` 0.6) inside a flame-orange halo (`HOT_HALO_HEX` #ff8f3d, `HOT_HALO_SIZE` 1.3 m; the money halo is 0.95 m) |
| Money ball / perfect make | + the mode's sparks 20 + the rim's sparks 26–32 + the trail's white flash | gold ball, gold halo, gold screen flash, ring of light and its echo, net flare (all as before), no sparks |
| Rim on fire | ring of flame particles (up to 25 on a phone) and embers one make short (≈ 5) | a crown of flame on the iron: one additive sleeve painted with the flame particles' own teardrop, 9 tongues round, 0.5 m tall on fire and 0.2 m one make short, strength 0.85 / 0.45, orange (emissive 1.4 / 0.7 / 0.2, the teardrop as its shape), flickering ±15 % and turning 0.8 rad/s (still under reduced motion) — `hoopsLook.PHONE_FLAME_CROWN` |

Why light rather than a shared 18: the effects overlap in time (a hand on fire burns the whole possession; two balls fly at once, so a hot
flight's trail meets the last make's splash), so a shared budget would trim the owner's splash or need per-frame bookkeeping, and at
phone size a 0.1 m trail and 5 embers barely read. A halo, a glowing ball and a flame crown read at a glance and cost no particle. Cost:
the crown is one draw and one active mesh while the rim burns (the flame system it replaces was one draw); the hot halo one draw and one
mesh during a hot flight (the trail it replaces was one draw); the hot ball's glow is a material swap (no draw). Every new number is a
look number: **flagged**, the owner's eye is the judge.

**Census** (`scripts/probes/fx-phone/fx.mts`, the static zone page, sideways phone profile 844×390 DPR 3, SEED 7, `?perf=off`, virtual
clock; DRIVER=green holds each shot and lets go in the green, so the streak builds, the rim catches fire and the money balls land on
fire — the worst case the budgets lane assumed but never saw):

| Run | Live particles, worst frame | Frames over 18 | Draws max | Active meshes max |
|---|---|---|---|---|
| before, 30 game s | **114** (money make on fire: trail 25 + flame 19 + sparks 32 + 20 + splash 18) | 1,114 | 248 | 113 |
| before, worst by moment | hot-hand make 101 · money make 96 · money make on fire 114 · plain (perfect) make 84 | | | |
| after, 20.3 game s | **18** (the splash) | 0 | 248 | 112 |
| after, worst by moment | hot-hand make 18 · money make on fire 18 · plain make 18 | | | |
Draws and meshes: the same worst draws (248) and active meshes within one (112 vs 113) on the same seed; the games part ways after the
first particle (particles draw from the same seeded random), so the frames are not the same frames. Texture memory: the new pieces are two
64² canvases (≈ 32 KB). `assumption:` the sweep rows' 6 s window (rig driver) is unchanged by construction: it holds no hot flight and no fire.
Finding (not this lane's): with the green driver the 3-Point worst active-mesh frame is 111–113 in both builds, over the row's 103 (the
row is measured with the rig driver in 6 s, which never reaches a streak or a replay).

**Desktop and TV: unchanged by construction, not yet measured on the rig.** The knob is read only after `felTier === 'mobile'`
(`phoneFx = … === 'mobile' && feel(…)`), so on desktop and TV it is never read: no hot halo is built (`hotHalos` null), the rim gets
`particleFree: false` (exactly the old path; `phoneFx.test.ts`' control: no crown, the sparks and flames still fire), and the trail and
sparks gates are open as before. The rig's frame-for-frame check (knob 1 vs 0 vs 1 on the desktop profile) was tried and did not finish:
the desktop scene draws ~1,200 calls a frame and a hold reached 3.7 game s, before any make; the short re-run (the opening 3 s, knob on /
off / on) was withdrawn when the coordinator held the rig for the release smoke. **Open:** that A/B, when the rig is free.

**1v1 and 3v3, the longer count** (DRIVER=rig, the rows' own pad, 24 game s, sideways, SEED 7 / 11 / 13; no code changed in either mode):

| Row | Seed / game s | Live particles, worst frame | What was live | Draws max | Active meshes max |
|---|---|---|---|---|---|
| onevone | 7 / 24 | **18** at 19.25 s | the net splash 18 | 100 | 55 |
| threevthree | 7 / 24 | 0 | (no make: the rig's pad never scored) | 206 | 86 |
| threevthree | 11 / 14.6 (the hold's wall cap) | 0 | (no make) | 206 | 86 |

1v1 SEED 11 / 13 and 3v3 SEED 13 were queued but not reached: five lanes share the rig and a hold now plays 7–15 game s in 13 minutes.
**New limits: onevone particles 12 → 18** (measured 18, written as measured; no +20 %: the brief's "round up, no headroom unless the
method calls for it"), **threevthree 12 → 18** (measured 0 is written as measured; the budget is the splash's 18 — the same
`EffectsKit.burst(RIM, 'net')`, 18 on a phone — `assumption:`, flagged, because the rig's pad does not score in 3v3).
Found in the code, not seen in any count (reported, not capped): both modes can stack more on a phone than the splash — a 3v3 big shot
fires sparks (20) over the shooter with the splash (38), both modes light a shot trail at momentum ≥ 70 (≈ 20, the hot hand's), and a
drift or a cut puffs dust (26). If a longer or scripted count shows them, the same kind of phone cap fits (a knob per mode); not done
here, because the brief asked for a cap only where measured past 18.

**Two faults the rig and a preview found, fixed.** (1) The hot ball's glowing leather was cloned on the first hot flight; by then the rack
balls' set batches had put their material plugin on the shared leather, the clone threw and the run stopped at the first hot flight.
The clone is now made when the skin lands (as the money clone is) and a failed clone keeps the leather. (2) A preview render of the crown
beside the desktop flame particles showed one pale tongue: a DynamicTexture clamps by default (so 9 tiled nothing) and an emissive texture
adds its near-white core over the colour. The teardrop now wraps round the iron as the shape only, and the colour is the flame's orange.

**Guards.** `scripts/mobile-budget-tests.ts` with the shipped table: green; with threepoint measured particles set to **19** (a copy of the
table): **1 FAILED** — "threepoint.particles: measured 19 is over its budget 18". `lib/babylon/hoops/phoneFx.test.ts` pins the row's budget
at 18 and the splash (18) inside it, the rim held particle-free firing nothing on any make or fire level (with a control that the same rim
without the option does fire), the crown, reduced motion, and the mode's wiring. `ParticleBudget.test.ts` and `hoops-phone-budget-tests`
green.

Evidence (lane scratch, `fx-phone/`, left = before, top the frame, below a zoom on the rim): `3pt-phone-hot-hand-flight-before-after.jpg`
(the hot hand's ball in the air: trail, flame, sparks → the glowing ball in its halo) and `3pt-phone-hot-hand-make-before-after.jpg` (the
make on fire: 82 → 18 live particles; the crown on the iron). The runs part ways after the first particle, so the two frames are the same
moment of play (the same kind of make, a fixed number of frames after it), not the same pixels. **Open:** the money make's after picture: on
fire the money make cuts to the replay in the same frame, so it has to be taken in flight (queued, withdrawn for the release smoke).
## players-cc0, 2026-12-07 (owner: "Did we improve our models? Trying to close the gap between us and 2k." → "Both": CC0 players now, the art agent's console-grade players later)

Group **"Art · players"**, two switches appended, **both shipped ON**; each at 0 is the face before this lane exactly. Read once when a body
spawns; each takes `?art.<name>=0|1` for one load. New art: one CC0 pack, `public/models/players/face-cc0/` (built by
`scripts/art/face-cc0-build.mts` from MakeHuman's CC0 assets: the faceunits01 shapes by Mika Suominen, the high-poly eyes, teeth_base,
tongue01, eyelashes01; licences and sha256 in its CREDITS.md). It fits **every MakeHuman body the game spawns** — the kit bodies every
player wears and the 24 forge rivals (one vertex order, 14,517 skin vertices, checked by UV in the build and by count in
`scripts/face-rig-tests.ts`) — and their LOD files (by UV). The art agent's bodies (brief §1.7) carry the same shape names as glTF morph
targets and are driven by the same code (`faceLife.morphSink`).

- `art.faceRig` **1, new** (`core/faceRig.ts`): **51 face shapes** with the brief's names (§1.2: all 34 of the performance set, plus the
  rest of the standard set; the jaw is `jawDrop` because `jawOpen` is the Creator's own small slider on the kit and stays exactly what it
  was; the Closet's sliders are unchanged — these are not morph targets, so `morphNamesOf` never lists them). Stored once per scene as a
  half-float texture of the 3,313 skin vertices (and the parts' vertices) the shapes move, read in the vertex shader (a material plugin,
  after Babylon's own morphs, before the skinning); a body carries its scale and its 12 strongest shapes as uniforms; a skin vertex finds
  its row through a per-skin lookup texture at `gl_VertexID`, so the phone's merged body (bodyMerge) draws the same shader (found on the
  rig: a row attribute on the skin split the merged bodies apart, 3v3 sideways 73 → 92 active meshes; fixed before shipping). Desktop and TV also
  get the brief's §1.3 parts: **eyeballs** (MakeHuman's high-poly eyes simplified to 1,000 triangles for the pair, wearing the body's own
  eye material: its iris colour and art-p1's wet coat, catch-light and lid shade; the old 86-triangle eyes hidden under them), a **cornea**
  shell (352, clear, wet), a **lid-occlusion strip with a tear line** (224, dark under the upper lid, a wet light line on the lower),
  **teeth, gums and tongue** (2,648: teeth_base simplified from 7,120), **lashes** (368, upper and lower cards). A forge rival's own brow
  card gives way to art-p1's fitted brows (they follow the brow shapes; the card cannot). Phones: the shapes on the skin only (no brow
  shapes: a phone rival's card cannot follow them) — **no new mesh, no new draw**; one data texture per scene. WebGPU: the face as before.
- `art.faceLife` **1, new** (`core/faceLife.ts`): a **blink** every 2–6 s (70 ms closing, 40 ms shut, 120 ms opening, the second eye
  12 ms behind, one in six a double); the **eye looks** follow the gaze art-p1's eyeLife computes (the ball in 1v1 and 3v3) — on desktop
  the new eyeballs turn by the shapes (eyeLife's iris shift is turned off for them), on a phone the lids follow the iris; an **effort**
  face while a shot, layup or gather clip plays (brows down, eyes narrowed, lips pressed, a sneer), harder on a dunk (the teeth show);
  a **shout** on a celebration clip, or when the booth calls a dunk, a buzzer or a big make and this body took the last shot (within 4 s),
  then a **smile**; a small make is the smile; blocked, a moment of **surprise**. The booth's calls reach the faces through
  `crowdLife.onCourtMoment` (the same calls that move the crowd; told whatever `art.crowdReactions` says). **Every number here is a new
  LOOK number** (the expressions' weights in `FACE_EXPRESSIONS`, the blink and envelope timings): none is a tuned feel number, none
  changes play, a timer, a score or a hitbox.

**Phone rows, measured** (`_perf-sweep.mts` as the rows are measured: the esbuild zone page, `scripts/probes/phase1-close/run.sh sweep`,
SEED 7, RASTER 4, 6 game s, `?perf=off`, upright and sideways, the worst frame of each run; knobs as shipped vs
`feel={"art.faceRig":0,"art.faceLife":0}` in the same session). One run a row this round (the gate queue was long and the release smoke
held it for an hour); the 3v3 row, the tightest, has its same-session before.

| Row | Draws upright / sideways (budget) | Active meshes upright / sideways (budget) | Texture MB (budget) | Bodies (budget) | Particles (budget) |
|---|---|---|---|---|---|
| `threevthree` before (rig off) | 184 / 206 (208) | 77 / 86 (98) | 168.2 (174) | 8 (10) | 0 (12) |
| `threevthree` after | **184 / 206** | **77 / 86** | **169.4** | 8 | 0 |
| `threepoint` after | 147 / 237 (264) | 69 / 99 (103) | 160.9 (173) | 8 (10) | 18 (118) |
| `dunk` after | 80 / 129 (155) | 57 / 76 (81) | 202.3 (220) | 7 (9) | 4 (12) |
| `onevone` after | 95 / 107 (126) | 47 / 59 (69) | 133.2 (156) | 4 (5) | 0 (12) |

Every number is inside its row; the rig costs a phone **+1.2 MB of texture and nothing else** (the shapes' half-float table and the
skins' row lookups). The 3-Point and Dunk numbers match the rows' last record (lane/budgets: 238 / 99 / 160 MB and 129 / 76 / 201 MB); 1v1 reads 107 / 59 / 133 MB against its 105 / 57 / 130 there, which predates the court watchers (lane/watchers, +4 draws / +4 meshes / +7 MB in 3v3).
**Found and fixed on the way:** the first build marked each skin vertex's row with a vertex attribute, which changed the skin's attribute
set, so the phone's merged bodies (bodyMerge) fell apart: 3v3 sideways 186 → 201 draws, 73 → 92 active meshes, shadow draws 15 → 30
(still inside, but a regression). Rows now come from a lookup at `gl_VertexID` and the 3v3 row reads exactly its before.

**Pictures** (session scratch `players-cc0/evidence/`, left = before): the face front, three-quarter and close-ups, the body, the rival's
face and the 1v1 at the play camera, desktop 1280×720 and the phone; a blink strip (33 ms a frame) and a shout strip (0.23 s a frame,
the shout then the smile) on both. **Desktop cost** (the 1v1's frozen frame, 1280×720, rig off → on): draws 668 → 711, active meshes
176 → 197 (seven MakeHuman bodies on the court — the two players and the watchers — × five parts, less the culled), texture 459 → 465 MB
(the teeth atlas, the lash card, the shape table), shader programs compiled by the 14 s still 305 → 332, **0 compiled after the intro**
on either. **Found and fixed:** a forge rival's brow card rides under the same `eyes` name and material as its eyeballs; the first build
fitted the new eyes to it (they sat at the brows, wearing its material). **Known, next pass:** on the shout the open mouth reads mostly
as the mouth's inside — the teeth read in some frames and not others (the lips' inner skin covers them at most angles); at the play
camera the faces are a few pixels tall, so the change shows in close-ups and replays, not in the wide 1v1 view.

## sharp-edges, 2026-12-08 (owner pick 2026-12-07: "Sharper edges: smooth the jagged edges on hair, jerseys and outlines (better anti-aliasing), and sharper textures on phones using the new compression"; group "Render · edges")

Code: `lib/babylon/scene/renderEdges.ts` (+ test), mounted by `scene/LightRig.ts` right after the post pipeline; `core/canvasFit.ts` and
`core/lookStack.ts` for the backing budget. Every switch is read once, when a game mounts; each also takes a one-load URL value
(`?render.edgesAA=0|1`, …) for the owner's A/B. Probe: `scripts/probes/sharp-edges/edge-shots.mjs` (the hoops-gap rig, the real 1v1,
the game's own light and post; each variant drawn into the SAME frozen frame through the dev seam `window.__FEL_EDGES__`, zoomed
crops found by projecting the scene, look-venues' edge numbers) and `sbs.mjs` (before | after sheets, left = before).

**Found on the rig: the desktop has had no anti-aliasing in every mode with replays.** The camera's post chain on the 1v1 (desktop
tier) read `SSAOOriginalSceneColor:1, ssao, BlurH, BlurV, ssaoCombine, circleOfConfusion:4, …, imageProcessing, sharpen`. The pipeline
puts its 4x MSAA on its own first pass, but the replay's depth of field (`ReplayDirector.mountReplayDof`, desktop and TV, every mode
with `replay: true` — 1v1, 3v3, 3-Point, the Dunk's harness, the fights, the boards, the racers, the net sports) rebuilds the pipeline
after the SSAO attached; the rebuild re-attaches it behind the SSAO, so the scene was drawn into the SSAO's 1-sample pass and the 4
samples sat on the depth-of-field pass, a full-screen copy with nothing to smooth. That is why art-p1 saw stair-stepped brows and
silhouettes on the desktop (it put them down to the skin's pre-pass).

- `render.edgesAA` **1** (`EDGES_AA`): desktop and TV — the samples follow the pass the scene is really drawn into (`routeSamples`, on
  every camera render and after every pipeline rebuild), and leave any later pass (its MSAA buffers were memory for nothing); FXAA
  where a GPU cannot multisample at all (before: no smoothing there). Phones — the FXAA they already have, plus the sharpen below
  when it is above 0. 0 = as before.
- `render.phoneSharpen` **0 — ships OFF, flagged** (`EDGES_PHONE_SHARPEN`; 0.15 measured, a new look number; desktop keeps its 0.25):
  a light sharpen after the tone map on phones. Measured at 0.15: the phone frame's detail energy on the hero 4.36 → 5.25 per pixel
  (+20 %: the jersey number and the court grain come back from the FXAA's softening) with the silhouettes still smooth by eye; but it
  is one more full-screen pass and **one more draw, and the Venice hub's sideways worst frame went 66 → 67 against its 66 budget**.
  So it waits for the owner: raise that row by one, or keep it off. `?render.phoneSharpen=0.15` shows it for one load.
- `render.hairCoverage` **1** (`EDGES_HAIR_COVERAGE`): the alpha-tested hair cards — the kit body's and the rivals' `hair.<style>`
  and the Creator's `felHair` — through one material plugin attached by name at load (players-cc0's files untouched; its lash cards
  `hair.brows` are alpha-BLENDED and the plugin leaves them as they are). Every tier: a strand's alpha grows 0.25 per mip level below
  the full map (`HAIR_COVERAGE_PER_MIP`, Ben Golus's coverage-preserving cut-out), so hair does not thin and shimmer with distance.
  Where the target being drawn is multisampled (desktop and TV): alpha-to-coverage — the cut becomes a sharpened coverage of the
  samples, so the hairline is smoothed like a silhouette; the coverage is kept out of the target's alpha (colour mask). 0 = as before.
- `render.groundAniso` **1** (`EDGES_GROUND_ANISO`): every floor and ground surface's maps at up to 16x anisotropy, every tier (the
  hoops court and the Venice ground already were: `venue.courtDetailV2`). No memory, no pass. No visible change on the rig
  (SwiftShader); kept because it is free. 0 = as before.
- `render.highBackingMpx` **0 — ships OFF, flagged** (`EDGES_HIGH_BACKING_MPX`): the high tier (a discrete GPU, or Graphics:
  Quality) may draw more than canvasFit's 2.1 M backing pixels. A 1:1 screen is never cut (canvasFit's floor), so this only moves
  HiDPI screens: a retina laptop at 1512 × 982 CSS draws at DPR 1.19 today, 1.58 at 3.7. No frame-rate guard runs on desktop and the
  rig cannot time a GPU, so the owner's screen decides: `?render.highBackingMpx=3.7`.

**The per-tier caps, reviewed (not changed):** phones stay at 2 backing px per CSS px (canvasFit) and the 2.1 M budget — a DPR-3 phone
at 3 would be 2.25x the fill, and the governor (phones only) would take it back under load; every tier's floor is 1:1.

**Pictures** (session scratch `sharp-edges/evidence/`, left = before; the 1v1 at the play camera, desktop 1280 × 720 and the phone
390 × 844 at DPR 3; crops enlarged without smoothing): `play-onevone-desktop-{rim,jersey,hair,court,frame}.jpg`,
`close-onevone-desktop-hair.jpg` (the camera parked 0.9 m from the head: before | MSAA only | MSAA + the hair's coverage),
`play-onevone-phone-*.jpg` and `close-onevone-phone-*.jpg` (with the 0.15 phone sharpen, which ships off), `scatter-close-*.jpg`. Edge
numbers per crop (hard steps of 64+ per 10k pixel pairs; detail energy per pixel), today → on:
- desktop, play camera: rim 1429 → 1161 hard (−19 %), jersey 1175 → 1059 (−10 %), hair 1388 → 1220 (−12 %), the court's painted lines
  581 → 578 (texture: no AA pass reaches it). By eye: the backboard, rim, pole, jersey and the players' outlines lose their stairs.
- desktop, close-up: the head's crop 190 → 121 hard with the MSAA, 119 with the hair's coverage; by eye the hairline's cut-out edge
  goes from stepped to smooth only with the coverage (MSAA alone cannot touch an alpha-tested edge).
- phone, play camera, with the 0.15 sharpen (shipped off): detail energy 4.36 → 5.25 per px on the hero, hard steps 12.5 → 54.5 (the
  sharpen restores contrast; the silhouettes stay smooth by eye). The phone's shipped change is the hair's coverage and the ground's
  filtering, which the play camera barely shows (the head is a few pixels; the court already had 16x).

**Frame time on the rig** (SwiftShader, a CPU rasteriser: the frozen frame drawn 3 × 8 times, the worst of the three medians): desktop
48 ms today → 26 ms with the MSAA → 70 ms with all on; phone 49 → 26 → 16 ms. These move with the shared box's load, not with the
change (the phone's "today" is the slowest of its three); no GPU number can be taken here. Desktop memory: the 4 samples move from the
depth-of-field pass to the scene's pass, the same size; net about 0.

**The skin scatter (`art.skinScatter`, not changed here):** with the pre-pass on, the frame still came out stair-stepped on the skin's
silhouette (ear, jaw, nape) after the fix (`scatter-close-onevone-desktop-hair.jpg`): the scene is drawn into the pre-pass's own
multi-target, which `render.edgesAA` now gives 4 samples, but the scattering pass that composes it does not antialias on the rig.
Found too: `skinScatter.ts` gives the pre-pass the most `samples` any pipeline lists — the SSAO pipeline's `samples` is its 16 kernel
taps, not MSAA — so the pre-pass asked for 16 (`render.edgesAA` sets it to the pipeline's 4). **Verdict: art.skinScatter should not
ship yet**; its next step is unchanged (a real desktop GPU is the judge).

**The phone rows** (`_perf-sweep.mts` the way the rows are measured: the esbuild zone page, 390 × 844 upright and 844 × 390 sideways
at DPR 3, the mobile tier, SwiftShader, 4× CPU, SEED 7, RASTER 4, 6 game s, `?perf=off`; the worst frame of the run; through
`scripts/probes/phase1-close/run.sh`, one mode per hold, `?feel=` with the three switches at 0 (off) and as shipped (on); budgets
unchanged). Draws / active meshes / texture MB / bodies / particles, upright · sideways:

| Row | Off (the frame before) | On, as shipped | Budget |
|---|---|---|---|
| `onevone` | 95/47/132/4/0 · 106/58/132/4/0 | 95/47/132/4/0 · 107/59/132/4/0 | 126/69/156/5/12 |
| `threevthree` | 186/77/168/8/0 · 206/86/168/8/0 | 185/77/168/8/0 · 206/86/168/8/0 | 208/98/174/10/12 |
| `dunk` | 80/57/201/7/4 · 129/76/201/7/4 | 80/57/201/7/4 · 129/76/201/7/4 | 155/81/220/9/12 |
| `threepoint` | 147/69/160/8/18 · 237/99/160/8/0 | 147/69/160/8/0 · 237/99/160/8/0 | 264/103/173/10/18 |
| `venice_hub` | 61/41/84/1/0 · 66/50/84/1/0 | 61/41/84/1/0 · 66/50/84/1/0 | 66/65/88/2/0 |

The shipped switches add no draw, no mesh, no texture and no pass on a phone (the hair's coverage is shader arithmetic, the
anisotropy a sampler state); the run-to-run spread of a worst frame is a draw or a mesh (1v1 sideways 106 → 107 is the same build's
spread: a second "on" run read 98 / 53; 3-Point's 18 particles off and 0 on is a make's net splash landing inside one run's
window and not the other's). **With the 0.15 phone sharpen** every row gains its one pass and one draw (1v1 98 · 88,
3v3 185, Venice 62 · **67 over 66**), which is why it ships off. Runs: one off and one or two on per row, not three — the shared box ran
a 3v3 sideways sweep in 11 minutes and crashed the browser twice when several modes shared one, so each mode got its own hold;
`assumption:` the counts are the seeded frame's and repeat (they did, run to run, within one draw or mesh). The KTX2 question below
needs no row: nothing was re-encoded.

**Sharper phone textures with KTX2 (blocked, not built).** The phone caps that halve maps today (`scene/phoneTextureCap.ts`): the kit
body's 2048² skin uploads at 1024² and its other maps (six hair styles, eyes, shoes, clothes: 1024²) at 512²; the far props (bus,
sedan, ball, watchers) 1024² → 512²; no other hoops model ships a map over 1024² (the rivals' files are 1024² / 512² already). An RGBA
1024² map with mips is 5.6 MB on the GPU; the same map in KTX2 transcodes to ASTC 4×4 / ETC2 RGBA / BC7 at 1 byte a pixel, so a
2048² skin costs the same 5.6 MB and a 1024² hair map the same 1.4 MB as today's halved RGBA ones — double the resolution at the
same memory, every row unchanged in MB. The LOD files art-pipeline made are KTX2 but at the phone sizes (LOD1's skin 1024², hair
512²), so they bring no extra sharpness. Making full-size KTX2 maps needs the encoder: **`ktx2-encoder` 0.6.0 is in package.json
(owner-approved 2026-12-04) but missing from the shared node_modules**, and lanes may not install. Next step once it is installed: the
art-pipeline's KTX2 step at full size for the kit body's phone file, and the phone cap told to leave compressed maps alone (they cannot
be resized at upload anyway).

## adv-phone, 2026-12-08 (lane/env-world1's finding: the story over its phone row on a whole-world sweep; owner: "Basketball smooth on phones", the standard for every mode; group "Perf · story phone")

**The finding.** On a sweep that sees all of World 1 (8 s of play, then the party warped to seven spots), the story's phone row
`adventure-story` (86 draws, 52 active meshes, 80 live particles) was already over before Stonerise's new look: 109 / 56 / 102–162. The
row had been measured at one spot. This lane's rig (`scripts/probes/adv-phone/phone-rig.mts`, JOB=perf: w1-rig's page, profile, drive and
spots, all seven) also says what the worst frame is made of: the draws split by the viewport they went into, the meshes drawn and the
shadow casters by name, the live particles by system, and the shadow cache's re-bakes.

**What the worst frames were** (the story as shipped, the merged release): the worst draw frame, the same 109 in every run upright and
sideways, is a **shadow re-bake at the field** (the phone's cached shadow map redrawn when a monster settles after the warp): 72 draws
of the picture + 32 into the shadow map + 5 post. In the picture, the **hub across the void** was 21 of the 72 (its props alone ten,
one per model part, the 17 props of the hub's dressing; its trims, decor boxes and gate rings eight more), every frame you face north
from World 1, 250–530 m away in the haze. In the shadow map, the stand-in bodies' parts, and the hub's rocks and oaks and World 1's
birds, which their builders take out of a phone's map but the light rig had put back (it judges a mesh made after the play area is
known one frame late). The particles were all speed streaks: their system holds 300 and a dropped frame emits a whole frame's worth.

**Three new switches, appended, phones only (the mobile tier; desktop and TV never read them), each 0 = today:**
- `perf.storyPhoneStreaks` **1, new** (`lib/babylon/adventure/world/storyPhonePerf.ts` `STORY_PHONE_STREAKS`, caps `STORY_PHONE_CAPS`):
  the speed streaks' system holds 48 on a phone (was 300) and the grind sparks' 24 (was 140). The streaks are made for ~70 alive at
  full speed (240 a second, 0.18–0.3 s), ~58 on average: a smooth frame barely touches the cap; a dropped frame no longer doubles the
  streaks on screen when the phone is busiest. (`speedFx.ts`: an optional capacity on `SpeedLines` and `SparkEmitter`, defaults unchanged;
  the kart, the plane, the free-run and the yard pass none.)
- `perf.storyPhoneScene` **1, new** (`STORY_PHONE_SCENE`): the same picture in fewer draws. (1) The hub's 17 props fold into **one**
  static mesh: every kit material is the same PBR recipe but its colour (measured on the GLBs), so each part's albedo goes into its
  vertices and one white material draws them all; the fold's copy of the material has no sway (the hub keeps still, as before).
  (2) The stand-in bodies (the partner creature, the flying monsters and wisps, the boss's weak points) join their parts of one
  material into one mesh under the same pose: one draw in the picture and one in the shadow map instead of two or three. (3) What its
  builders take out of a phone's shadow map (the dressing, the Stonerise art) is swept out again 3, 30 and 120 frames after the props
  land, and the cache re-baked once: the hub's rocks and oaks and World 1's birds stop throwing their few small shadows, as
  `dress.ts` and `stonerise.ts` meant.
- `perf.storyPhoneFarHub` **250 m, new** (`STORY_PHONE_FAR_HUB`, 0 = never): past 250 m (on the ground, from the hub's floor; back 10 m
  nearer) a phone stops drawing the hub's small dressing (its props, trims, decor boxes and gate rings). The hub's floor, rim and upper
  level, its shape across the void, always draw. By the camera's layer (the thin-LOD batches' hidden layer), not by hiding: a hidden
  caster re-bakes the cached shadow map each time it is shown (measured: the first try hid them and added a full re-bake on the warp
  back into range), and layer 0 is taken back by bodyMerge (measured: the first hide undone).

**What it costs: nothing measurable, and the picture.** The same frozen frame rendered with the three switches' work on, off, on again
(JOB=shots, the hook `scene.metadata.felStoryPhonePerf`), the play camera, upright and sideways, at the causeway (530 m from the hub),
the field (300 m) and the arena (140 m, the hub drawn): on vs off differ by 0.02–0.48 of 255 on average (0.004–0.62 % of pixels by more than 16), on vs on-again
by 0.02–0.31 (0.015–0.55 %): the switches' difference is inside the frame's own noise (the partner's effects keep running in a frozen
frame, as env-world1 found). Upright / sideways: causeway 0.017 / 0.066 (on-again 0.049 / 0.020), field 0.216 / 0.098 (0.309 / 0.060),
arena 0.483 / 0.120 (0.258 / 0.052). The hook cannot undo two of the parts in a frame (the streak cap is a system's size; a joined body
stays joined), and neither changes a frozen picture: the body join is held to the same triangles in the same place by
`storyPhonePerf.test.ts`. Pictures: lane scratch `adv-phone/evidence/phone-<portrait|landscape>-<causeway|field|arena>-before-after.jpg`
(left = the switches' work off, right = on, the same frame).

**The row, measured** (the whole-world sweep; 390×844 upright and 844×390 sideways, DPR 3, touch, CPU 4×, `?perf=off`, the backing cut 4×
after load, 3 runs each way, off = the three switches 0, the same bundle, the merged release):

| Row metric (budget) | upright, off → on (3 runs) | sideways, off → on (3 runs) | worst of all, off → on |
|---|---|---|---|
| draws (86) | 109 / 109 / 109 → 77 / 77 / 78 | 109 / 109 / 109 → 81 / 77 / 77 | **109 → 81** |
| active meshes (52) | 55 / 55 / 55 → 39 / 39 / 39 | 55 / 55 / 55 → 39 / 39 / 39 | **55 → 39** |
| live particles (80) | 168 / 141 / 76 → 48 / 48 / 48 (all `speedLines`) | 135 / 94 / 72 → 48 / 48 / 48 | **168 → 48** |
| texture MB (120) | 36 → 36 | 36 → 36 | 36 → 36 |
| skinned bodies (8) | unchanged (no skeleton added or taken) | unchanged | unchanged |

The worst frame on is still a shadow re-bake (a monster settling after a warp): 52–56 draws of the picture + 17–20 into the map + 5;
the worst frame without a re-bake is 101 → 69.

Medians a frame: draws 81–83 → 57, of them into the shadow map 13 → 5; active meshes 49–50 → 31. **Inside the row in every run, with no limit raised or
lowered.** The row's `measured` drawCalls / activeMeshes / particles are written from the sweep; its notes (`profile`) name the sweep as the
method from now on. Texture memory is untouched (36 MB on the sweep's formula against the row's recorded 100 and budget 120; not re-written,
since lowering the budget is the owner's call: a finding).

**Desktop unchanged.** Nothing in the lane runs on a desktop or a TV (the tier gate: the caps come back null and the scene measures are never
mounted), so there is nothing to switch inside one frame there. Shown across loads instead (JOB=shots TIERS=desktop, three loads: knobs
on, knobs 0, knobs on again, art.world1Life 0 in all three so the sway and the motes do not move between loads), the frozen frame at the
causeway, the field and the arena: the scene's make-up is **identical** in all three loads at every spot (every mesh's name, state, layer,
material and vertex count; the particle systems' sizes, `speedLines` 300 and `sparks_grind_player` 140; the 285–291 shadow casters:
one hash), and the pixels differ only on the player's own body (its idle pose is wherever the clock left it: `desktop-arena-diff-mask.png`),
on vs off 0.39–0.50 % of pixels against on vs on-again 0.20–0.43 %. Pictures: `adv-phone/evidence/desktop-<spot>-off-vs-on.jpg`.

Not done (for the record): the hub's trims and decor boxes into one mesh by vertex colour (a StandardMaterial clamps the diffuse light
before it multiplies the vertex colour, so it is not the same picture); World 1's six folded prop meshes into one (env-world1's sway
differs by height per mesh); fewer monster shadows (they would show).

## variety-presentation, 2026-12-08 (owner 2026-12-08: close the gap between our basketball players and a console sports game, "variety + presentation"; group "Presentation · players")

Ten switches appended, each at 0 = the game before this lane exactly; each also takes `?<id>=<value>` for one load. A console sports game
is a quality bar only: nothing of its presentation, names, logos, graphics or UI is copied, and no game text names one.

**Variety for the AI bodies** (`core/npcVariety.ts`; never the player — CharacterLibrary calls it only for a body that is not dressing itself):
- `look.npcBodyVariety` **1** (0 off / 1 desktop and TV / 2 and phones): a seeded **build** per AI body on the basketball courts
  (`VARIETY_MODES`: onevone, threevthree, dunk, dunkduel, threepoint, carnival) — lean 15, wiry 15, athletic 30, strong 20, power 12,
  heavy 8 (weights) — drawn through the Creator's own shape renderer (`creator/shape/renderShape.syncShape`): per-segment **bulk** on the
  skin and every worn garment (neck, chest, belly, upper arms, forearms, thighs, calves; ±0.02 jitter per body), the **hands and feet**
  as a mesh scale (±3 %). **No bone moves**: no hitbox, no reach, no ball. Limb bulk is capped at 1.08 (`LIMB_GIRTH_MAX`: the sleeves
  and bands are rings measured on the unshaped skin with a 6 mm ease); a body wearing a chain keeps its chest as modelled; the head is
  never bulked (the face rig, brows and hair are fitted to it). **Heights** are the Creator's frame keys and follow its rule: inside the
  play clamp in casual places, **exactly 1.0 on the 1v1, 3v3, Dunk and 3-Point courts and in ranked play** (REACH-FREEZE,
  `playFrame.STANDARD_FRAME_MODES`: a taller body there releases the ball higher). So on those courts the bodies differ in build, never
  in height — lifting that is the R4 / R5 play-frame work, the owner's call. Phones only at 2: a shaped part carries one morph target,
  and the phone's far-LOD swap (`autoLodDistance`) keeps the full-detail part for a body whose morph count no longer matches its LOD.
- `look.npcAccessoryVariety` **1** (desktop and TV): three pieces appended to the code-built kit (`core/accessories.ts`) — an **arm band**
  (a thin tube round the biceps, `TUBE_SPANS.armband` 0.44–0.53 of the upper arm, on the arm the shooting sleeve is not on), a **knee
  sleeve** (`kneesleeve` 0.03–0.26 of the shin, under the knee), a **wide terry headband** (`wideband`: an open tube 4.2 cm tall fitted
  as an oval on the head's own skin, art-p1's band fit). About half the AI bodies get one piece more than they wore, never one they have
  (`extraPieceFor`), dyed white, black or their outfit's accent. Each piece is one more draw, so phones keep what they wore (the 3v3 phone
  row has 4 draws to spare). No asset: built in code like the first six, so no credits entry.
- `look.npcShoeVariety` **1** (every tier): the outfit was dealt by the spawn's TINT, so a 3v3 team stood in one pair of shoes. Each body
  now picks from white, black, grey or its outfit's own (`shoesFor`): a tint on a material it already has, no draw.

**Sweat over a game** (`visual/gameSweat.ts`, mounted by the harness for onevone and threevthree):
- `look.gameSweat` **2** (0 off / 1 desktop and TV / 2 and phones) and `look.gameSweatFullMin` **8**: every body's sweat rises linearly
  with the minutes of LIVE play (not the intro, a replay, the celebration or a pause) to full at 8 min. At full: the skin's sheen is 0.7 of
  A9.14's soaked skin (`GAME_SWEAT_SKIN`; roughness 0.58 → 0.41, specular 0.70 → 0.95), the skin 5 % darker, the jersey 14 % darker and
  0.08 less rough, the shorts half that. The hero's effort sweat (A9.14) now draws on top of it (`mountSweat`'s new optional floor: the
  wetter of the two). Uniforms only (albedo colour, roughness, specular): no define, no draw, no texture. Desktop and TV write when it has
  moved 0.02, checked every second; **phones every 5 s in 0.1 steps** (the cheap version).

**Presentation** (`scene/presentationCams.ts`, PRES_MODES onevone and threevthree; mounted by the harness on the bodies load() spawned):
- `pres.introCloseUp` **1** (0..1): the walk-in's player shot keeps pushing in to the head and shoulders — from 3.6 m (as before) to
  **1.55 m** instead of 2.9, the lens 0.62 → **0.50** rad, the camera up to eye level (0.85 → 1.5 m) and the look on the face (1.35 →
  1.58 m) — from the side the player FACES (their toes, read as the shot starts; the old side was "away from the play camera", which is
  the back of a player facing the rim). Same 1.5 s, same skip and hand-over; the crane is untouched; 0 = the old shot at every moment.
- `pres.celebrateCam` **2** (0 / 1 desktop and TV / 2 and phones): a **WIN** holds the result card **2.8 s** (`CELEBRATE_SEC`) for a slow
  orbit in to the winner's face (3.3 m at chest height → 2.0 m at the face, lens 0.62 → 0.50), behind the letterbox. The mode is held as for
  a replay; the result and score are the ones the mode passed. Any press skips to the card; never on a loss, with reduced motion or on an
  agent run; a run torn down mid-shot still records its win.
- `pres.dof` **1**: the intro close-up and the celebration put the background out of focus on desktop and TV, through the replays' own
  depth of field (`mountReplayDof`, compiled at load: no hitch; the depth pass refreshes only while a shot is on). Phones stay sharp.
- `pres.broadcastGrade` **1** (0..1): while a presentation shot is on screen (the intro's player shot, a replay, the celebration) the
  grade eases to a broadcast one — saturation +14, warm highlights (hue 38, density 16), cool shadows (hue 212, density 22), contrast ×1.07
  — written as uniforms on the grade the pipeline already runs (ColorCurves fields, the contrast field without its setter's scene-wide
  re-prepare). Live play keeps the venue's grade exactly. Every tier whose pipeline has the grade (it costs nothing).
- `pres.broadcastTonemap` **0, shipped OFF**: 1 draws the whole 1v1 / 3v3 on desktop and TV with Khronos' PBR Neutral tone curve instead
  of ACES (true jersey and skin hues). Set at mount (a define, compiled by the load). It changes live play's look: the owner's eye decides.

**MSAA (sharp-edges' finding):** the presentation shots never rebuild the pipeline (the depth of field is the replays', enabled at load);
on the rig the 4x multisampling stayed on the camera's first pass ("SSAOOriginalSceneColor", samples 4) in every still, the intro
close-up and the celebration included.

Every number above is a new LOOK number (`assumption:` by eye; the owner's eye is the judge). **No tuned feel number changed**: no speed,
timing window, difficulty or play-camera number; the gameplay camera during live play is unchanged.

## game-shots, 2026-12-08 (owner 2026-12-07, closing the gap to a console basketball game: "Shots fit the moment. The game picks the right shot for the situation: floaters, fadeaways, step-backs, layups by approach angle, dunks by run-up. How closely you're guarded really changes the odds. Moves chain into each other smoothly instead of snapping between clips."; group "Hoops · shots")

Three parts, 1v1 first; the 3v3 has its own two switches, wired and **shipped off** (not measured on the 3v3 rig in this pass). Every
switch's 0 is the game before, exactly. **No tuned number changed**: the open green, its centre, the meter's pace and timing, the free
finish (0.3), the contest model's weights, the AI's hands (`hoops.aiTiming*Ms`), the ai-defender knobs and anim-polish's are as they were.
Input latency: nothing here reads input later than before (the pick is made on the press frame, from what the frame already read).

| Knob | Ships | What it does |
|---|---|---|
| `hoops.shotSelectOn` | **1** | 1v1: the shot is picked from the situation (`lib/babylon/hoops/shotSelect.ts`), on top of classifyShot's pick, changing it only where the situation names another shot (below). |
| `hoops.shotSelect3v3` | 0 | The same for the 3v3 hero (wired, not measured: the owner's call). |
| `hoops.shotOddsOn` | **1** | 1v1: where the man stands and the kind of shot change the green's WIDTH (below). Both sides of the ball (my shots and the rival's jump shots). |
| `hoops.shotOdds3v3` | 0 | The same in 3v3. |
| `hoops.contestBehindK` | 0.4 | On a jump shot a man straight behind you puts this share of his distance, hand and closeout terms on it; beside 0.7; in front all of it. His contest jump, a finish's contest and the block are unchanged. 1 = as before. |
| `hoops.contestBiteJump` | 0.3 | A jump shot's green × (1 − this × contest) on top of the meter's own narrowing: a smothered jumper is a long shot, an open one untouched. |
| `hoops.runnerMaxM` | 4.6 m | The runner's far edge (its near edge is the floater's 3.4 m). |
| `hoops.shotEntryMatch` | **0** | A gather, a finish or a footwork clip is entered at the frame of its wind-up that best matches the body (legs, spine, arms; the bones' motion too), and the animator's own crossfade into it is given more frames when the body is far from it (`lib/babylon/anim/entryMatch.ts`). Drawn only. **Ships off: measured no gain with today's clips (§3).** |
| `hoops.shotEntryMax01` | 0.3 | The furthest into a clip an entry may start (half of a finish's wind-up before its release always kept). |
| `hoops.shotEntryFadeMaxSec` | 0.15 s | The longest that crossfade gets (asked 0.06 s + 0.0025 s a degree past 15°; the beat rule's 0.1 s floor still holds, so it only lengthens past ~31°). 0.06 = as before. |

### 1. Which shot now comes out when (1v1, `hoops.shotSelectOn` 1)

| Situation at the press | Before | Now |
|---|---|---|
| Driving in (≥ 2.6 m/s at the rim), still pushing the stick at the rim, 3.4–4.6 m out, a body ahead (≤ 2.8 m, in front) | a pull-up jumper (or a hop step with turbo) | **RUNNER**: a one-foot floater off the stride on the hand away from him (`bball_floater`/`_left`, priced 0.92: its green × 0.92). Let go of the stick, or pull it back: the pull-up. |
| Set (≤ 1.6 m/s), him on your chest (≤ 1.35 m, in front), stick pulled off the rim, 2.4–6.5 m | the step-back | **FADEAWAY** (face-up), drifting away from him (`bball_fadeaway`) |
| Stick pulled back with him 1.35–2.4 m off, or the step-back dribble | STEP-BACK (priced as a jumper) | **STEP-BACK**, priced 0.92 (green × 0.97) |
| Moving ≥ 1 m/s, no runner | PULL-UP (priced as a set jumper) | **PULL-UP**, priced by its pace (−6 % at a sprint), its drift across the body (−5 %; HUD "PULL-UP — ACROSS" past 0.6 of the pace sideways) and the hand it comes off (−2 % off the left-hand dribble) |
| A layup down the middle (≤ 28° off straight on), ≥ 2.6 m/s, open, nobody in front | LAYUP (the finger roll needed ≥ 3.2 m/s and ≤ 0.2 contest) | **FINGER ROLL** on the floor side's hand |
| A layup along the baseline (≥ 62°) | LAYUP on pickLayupSide's hand | **BASELINE LAYUP** on the outside (baseline) hand, the other hand when he is on that side within 1.6 m |
| A layup off the wing (28–62°), at the rim at ≥ 2.6 m/s, him 1.0–2.4 m ahead in the path, no stick sell | a layup into him (or a hook / floater read) | **EURO STEP**: sells toward him, crosses away (`planEuro`, the existing footwork) |
| A layup with him ≤ 1.6 m | pickLayupSide (the off hand only when he is on the strong side) | the hand **away from him** |
| A floater | always the right hand | the hand away from him (≤ 3 m), else the ball hand |
| A clean straight dunk (no poster, no crowd, < 0.45 across), the run-up < 1.2 m at ≥ 3 m/s | POWER SLAM / TOMAHAWK by speed | **TWO-HAND FLUSH** (two feet, the short gather) |
| The same off a run-up ≥ 3 m | POWER SLAM below 5 m/s | **TOMAHAWK** (one foot, the long run) |
| Anything else (the post, a stick shot, the hook, a reverse, the acrobatic layups, the Mikan) | | unchanged |

### 2. The odds (`hoops.shotOddsOn` 1): the green still decides; only its width moves

Inside the existing verdict model (`hoops.skillShotOn`: a release inside the green goes in; RimDecides draws the ring's look). Three
changes to the WIDTH the release is judged against, applied where the meter starts (what you see) and again at the release (the narrower
of the two, as before), for my shots and the 1v1 rival's jump shots alike (`SharedShot.releaseHalfSec` / `aiRelease`):
1. **Where he stands** (jump shots only): his distance, hand and closeout terms × `contestSideK` (1 in front, 0.7 beside, 0.4 straight
   behind). Before, a man behind you contested a jumper exactly as much as one in your face at the same distance.
2. **A contested jump shot bites**: × (1 − 0.3 × contest).
3. **A harder shot of its style**: × (the pick's price ÷ the style's plain price) — the skill model had been ignoring the price
   (`pctMod`) altogether, so a baseline fade was timed like a straight fade and a step-back like a set jumper.
Not changed: the open green (a man ≥ 2.6 m away: ±57 ms on a 5 m jumper, before and after), the free finish (an uncontested layup goes in),
a finish's own contest narrowing, the meter's pace and its centre.

**Headless** (`scripts/probes/game-shots/odds-table.mts`: a person's hand = a release error of σ 45 ms; the one contest model with his
hand up and square; the release window exactly as the hero's): make %, before → after.

| Shot | nobody | 1.8 m in front | 1.4 m in front, hand up | 1.1 m in front, hand up | 1.1 m beside, hand up | 1.1 m behind, hand up |
|---|---|---|---|---|---|---|
| Set jumper 5 m | 79 → 79 | 66 → 61 | 48 → 40 | 41 → **32** | 41 → **46** | 41 → **61** |
| Pull-up at a sprint 5 m | 79 → 76 | 66 → 58 | 48 → 37 | 41 → 29 | 41 → 42 | 41 → 57 |
| Step-back 6 m | 77 → 76 | 64 → 58 | 47 → 37 | 39 → 29 | 39 → 42 | 39 → 57 |
| Baseline fade 4.5 m | 63 → 59 | 49 → 42 | 35 → 26 | 29 → 20 | 29 → 30 | 29 → 42 |
| Runner 4.2 m (new; was a pull-up) | (79) → 100 | (66) → 62 | (48) → 38 | (41) → 29 | 29 | 29 |
| Layup 1.5 m | 100 → 100 | 73 → 73 | 47 → 47 | 37 → 37 | 37 | 37 |

So: a smothered jumper is about a 1-in-3 shot, a clean look near 4-in-5, and a man who has been beaten and is chasing from behind no longer
contests your pull-up like a man in your face; his chase-down still counts on a layup (ai-defender's block and the full contest).

**On the rig** (hoops-gap `drive.mjs poss`, my possessions only, 12 a seed, NODRAW, PRO; "before" = the lane's bundle with the three
switches at 0 (`hoops.shotSelectOn`, `hoops.shotOddsOn`, `hoops.shotEntryMatch`); points = the first shot of the possession, as
ai-defender's table). Two bots, because **the rig's own bot cannot feel a narrower green**: its release error is a share of the green it
sees (σ = 0.75 × the green), so it lands inside about 82 % of the time whatever the width. `BOT_HAND_MS=45` (new, additive) gives it a
person's thumb (σ 45 ms); `BOT_KEEP_STICK=1` keeps the stick where the drive had it at the press (the default bot lets go of the stick as
it presses, so it can never ask for a runner or a fade).

| PRO | Before | After |
|---|---|---|
| **Rig bot, seeds 7 11 13 17 23** | 59 possessions · **PPP 0.78** · stops 1.53 / 10 (6 strips, 3 blocks) · blocks 3 / 50 | 55 possessions · **PPP 0.95** · stops 2.18 / 10 (7 strips, 5 blocks) · blocks 5 / 49 |
| make by contest (open < 0.05 · light < 0.3 · contested < 0.6 · tight ≥ 0.6) | 15/15 · 1/1 · 3/4 · 6/30 (20 %) | 11/11 · 2/2 · 5/13 (38 %) · 10/23 (43 %) |
| shot mix | reverse 19, jumper 13, finger roll 6, spin layup 6, scoop 3, layup 2, fade 1 | reverse 16, jumper 12, spin layup 6, finger roll 5, scoop 4, pull-up across 3, layup 2, hook 1 |
| **Person's hand (σ 45 ms, stick kept), seeds 17 23** | 24 · **PPP 0.67** · stops 3.75 / 10 · blocks 6 / 20 | 24 · **PPP 0.83** · stops 1.25 / 10 · blocks 3 / 20 |
| make by contest | 1/2 · 5/5 · 0/2 · 2/11 (18 %) | 4/4 · 0/0 · 4/6 (67 %) · 2/10 (20 %) |
| shot mix | euro 11, reverse 5, jumper 3, finger roll 1 | euro 14, reverse 3, pull-up 2, spin layup 1 |
| **ELITE, person's hand, seeds 7 11** | 24 · PPP 0.33 · stops 2.92 / 10 · tight 3/14 (21 %) | 21 · PPP 0.86 · stops 1.43 / 10 · tight 2/8 (25 %) |
| **ROOKIE, person's hand, seeds 7 11** | 24 · PPP 0.67 · stops 1.25 / 10 · tight 0/6 | 24 · PPP 0.67 · stops 0.83 / 10 · tight 1/5 (20 %) |

How often the pick changed the shot in this natural bot play: **18 of 109** squeezes (the after runs above) — 10 pull-ups named and priced,
8 finger rolls down the middle. The bot never asks for the rest (it lets go of the stick or drives to 1.7 m before it shoots, and steps
back only by its random flicks); the scripted scenario below reaches them (the runner is in the pictures).

Read with care: one seed's possessions after the first changed shot are a different game (the runs part), so the rows are samples
(PPP ± about 0.12 at 55 possessions, ± 0.2 at 24: ELITE's 0.33 → 0.86 is mostly that), not a replay. The **fun band** this lane holds PRO to is **0.80–1.00 points per possession** (ai-defender
shipped 0.84 on its build; this lane's base measures 0.78 on the release it starts from): after, 0.95 with the rig bot and 0.83 with a
person's hand. The rise with the rig bot is where the change meant it: a beaten man (beside / behind) no longer contests your jump shot
in full, while the bite on a tight one cannot reach the rig bot's hand at all. The lever is `hoops.contestBehindK` (1 = where he stands
does not matter). In the person's-hand runs the euro dominates the mix because the rig bot's drive sways the stick sideways, which the
game (before and after alike) reads as the euro's sell: a rig artifact, not the pick.

**Parity: the switches at 0 are the game before.** The release this lane started from (`d1e96178`, its own rig bundle) against the lane's
bundle with the three 1v1 switches at 0, seed 7, 12 possessions on the rig bot: the same 3,410 frames, the same random draws (854,652 in
frames, 39,693 outside), and all 681 game log lines identical frame for frame (the crowd voices' word picks left out: they come from
wall-timed audio decodes, as anim-polish found; the release line's new `label … front …` tail cut off for the comparison).

### 3. The chain (`hoops.shotEntryMatch`, shipped 0)

Built on anim-polish's layer, not beside it: the animator's own crossfade and anim-polish's snap easing stay the only blends; this picks
the frame a shot clip is entered at (the legs, the spine and the arms against the body as it is, the bones' motion too), re-paces it so
the release still lands on the green and the feet on the floor when they did, and asks the crossfade for more frames when the gap is big.
**Measured** (`scripts/probes/game-shots/shots-ext.mjs` + `analyze-shots.mjs`, seed 7 with the rival live and with him stood off; the
same game with the switch at 0 and 1 — frame-identical play: the same shots, contests and greens in every segment, the parity of a drawn-only
change): the largest one-frame turn of any key bone in the 8 frames after a shot's squeeze, summed over 13 transitions, **382° → 370°**
(−3 %, inside the noise; 4 of 13 worse, among them a step-back's legs, which a later entry runs through the plant faster). A later frame
was closer in only 2 of 13 (both the step-back gather, 31° → 18–24° of pose error); everything else opens from one stance, so the first
key was already the best of the first 30 %. The jumps that remain are mostly the **forearms** taking the ball at the gather (the carry),
and the strides that arrive on the wrong foot for a gather authored from one foot. **So it ships off**, kept for the foot-order twins in
`docs/ART-BRIEF-ANIM-SHOTS.md` (A7), which give it something to choose between.

### 4. Pictures (lane scratch `game-shots/evidence/`, left = before, right = after, captioned with the shot, its contest, its green and
the result)
`runner-before-after.jpg/.mp4` (before: a hop step into a pull-up jumper; after: the runner off the stride), `fadeaway-…`, `floater-…`,
`stepback-…`, `layupWing-…` (the wing drive: a jump hook before, a finger roll after with nobody in the path), `layupMiddle-…`,
`jumper-…` (contested), `open/jumper-before-after.jpg` (the open jumper: the same ±52 ms green before and after). The live-defender runs
part ways after the first changed play, so a pair is the same scripted input, not the same pixels.

### Not done / open
- 3v3: wired behind `hoops.shotSelect3v3` and `hoops.shotOdds3v3`, both 0; not measured on the 3v3 rig in this pass. No entry match in 3v3.
- The clips: every shot type the pick names but has no body of its own (the runner, the face-up and drifting fades, the off-hand and drift
  pull-ups, the side-step, the baseline and power layups, the contested jumper, the run-up dunks, the foot-order twins) is in
  `docs/ART-BRIEF-ANIM-SHOTS.md` with a block to paste to the art agent.
- Phones: no draw, mesh, texture or particle added (a few vector reads at the press); `mobileBudget.json` untouched.

## Hoops · smarter teams (lane/game-ai-teams, owner pick 2026-12-07 "smarter teams")

The rival reads how you defend across possessions, and 3v3 men off the ball keep spacing and cut. Three switches, each `0` = the game
before exactly (draw for draw: nothing extra is rolled with a switch off; pinned by `hoops/defenseHabit.test.ts` and
`hoops/offballTeamwork.test.ts`). Every number is new; the owner has felt none of them.

| Knob | Default | What it does |
|---|---|---|
| `hoops.rivalHabitOn` | **1 (shipped on, flagged)** | 1v1 and 3v3. He keeps a running cushion — how far you play off him while you are in front of him — possession to possession (`hoops/defenseHabit`). Sag and he shoots over you more (the sag read taken more often; in 1v1 a rhythm pull-up off the size-up; in 3v3 the pull-up at the end of the probe when no screen is called). Crowd and he goes at you (a shorter size-up, the go moves weighted up, the shuffle and the post-up down, more moves before he settles). × the tier's adapt rate: **ROOKIE never adapts** (bit-identical with the switch on). No make chance, contest or timing is touched. |
| `hoops.rivalHabitK` | 1 | How hard he leans on it (× adapt rate: PRO 0.35, ELITE 0.75). |
| `hoops.rivalHabitSagM` / `hoops.rivalHabitCrowdM` | 1.9 m / 1.2 m | A running cushion at or past the first is a full sag; at or inside the second a full crowd (the bodies rest 1.0–1.1 m apart). Set from the measured cushions: the rig's bot 1.0 m, a trailing human sag 1.77–1.86 m. |
| `hoops.teamSpacingOn` | **1 (shipped on, flagged)** | 3v3, both teams' men off the ball: the one of five spots (two corners, two wings, the top) with the most room from the ball and their team-mates, kept unless another is clearly better (0.8 m) — the drift and the lift (`hoops/offballTeamwork`). Was: one lane spot at 5.5 m. |
| `hoops.teamSpaceRadiusM` | 6.0 m | The spots' distance from the rim (the arc is 6.71 m in the corners). |
| `hoops.teamCutsOn` | **1 (shipped on, flagged)** | 3v3: the backdoor (his man up in the passing lane), the basket cut (his man left him for the ball), the give-and-go (he just passed), to the block with the most room, then spacing again; one cut per 4 s; a fresh brain waits 1 s. Their handler (PRO and up) hits an open cutter with a leading pass (his own lane read, 1.0 m wide). Their team cuts by tier: **ROOKIE never**. Your team-mates read every cut. |

**Measured** (`scripts/probes/ai-teams/teams-sim.mts`: the hoops-gap rig's loops on the real brains, the rig's bot on the ball — 1.0 m in
front, no lag, a poke every 0.6–1.6 s at 50 %, a block jump 220 ms after the gather — seeds 7 11 13 17 23 × 120 possessions = 600 a cell;
`sagset` / `crowdset` are patient humans 2.2 m off / 0.6 m in his chest, 220 ms late, never reaching. Points a possession are expected
values (each shot's make chance × its points). Left = before (all three 0), right = after (as shipped).)

1v1, the rival on the ball:

| Tier · defender | Points a possession | Stops % | Steals · blocks | Shot mix % (rim · pull-up · post · 3PA) |
|---|---|---|---|---|
| ROOKIE · bot | 0.805 → **0.805** | 63.2 → 63.2 | 158 · 0 → 158 · 0 | 59 · 41 · 0 · 41 → identical |
| PRO · bot | 1.149 → 1.159 | 46.2 → 45.3 | 99 · 0 → 115 · 0 | 79.0 · 10.6 · 10.4 · 20.8 → **80.8** · 9.1 · 10.1 · 19.0 |
| ELITE · bot | 1.441 → 1.442 | 29.5 → 30.0 | 73 · 0 → 74 · 0 | 93.5 · 2.3 · 4.2 · 6.5 → 91.3 · 4.2 · 4.4 · 8.6 |
| PRO · sagset | 1.096 → 1.134 | 45.2 → 43.3 | 0 · 0 | 71.0 · 25.7 · 3.0 → 61.8 · **35.8** · 2.0 |
| ELITE · sagset | 1.453 → 1.492 | 27.3 → 25.4 | 0 · 0 | 50.2 · 45.7 · 3.2 → 40.3 · **56.7** · 2.7 |
| PRO · crowdset | 0.960 → 0.934 | 52.0 → 53.3 | 0 · 0 | 100 at the rim both |
| ELITE · crowdset | 1.259 → 1.179 | 37.1 → 41.1 | 0 · 0 | 100 at the rim both |

Blocks read 0 in every 1v1 cell before and after: the scripted bot's jump never meets a 1v1 rival release in this sim (the brief's
"blocks" are reported as measured). Against a patient crowder he already goes to the rim every time, so "drives more" shows only against
the bot (PRO rim 79.0 → 80.8 %, post-ups down); there the earlier, bolder attack costs him a little (more steals by the reaching bot).

3v3, their possession (my three: the bot on the ball, two DefenderBrains):

| Tier · defender | Points a possession | Stops % | Steals · picks · blocks | Shot mix % (rim · pull-up · catch-and-shoot) | Assists a poss (assisted shots %) | Passes | Screens set | Cuts (backdoor / basket / give-and-go) | Passes to a cutter | Smallest gap between their three (m) | Off-ball men from the ball (m) | My mates on help % |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ROOKIE · bot | 0.449 → **0.449** | 79.1 → 79.1 | 135 · 3 · 1 → identical | 10.4 · 85.7 · 3.9 → identical | 0.085 (40.5) → identical | 0.36 → 0.36 | 0.25 → 0.25 | 0 → 0 (their ROOKIE team neither cuts nor takes the spots) | 0 | 2.48 → 2.48 | 4.03 → 4.03 | 12.5 → 12.5 |
| ROOKIE · sagset | 0.709 → **0.709** | 64.8 → 64.8 | identical | identical | identical | identical | identical | 0 → 0 | 0 | identical | identical | identical |
| PRO · bot | 0.824 → 0.835 | 60.4 → 58.3 | 132 · 8 · 1 → 114 · **41** · 18 | 17.0 · 68.0 · 15.0 → **34.8 · 44.9** · 20.2 | 0.191 (47) → **0.247 (58.4)** | 0.61 → 0.76 | 0.45 → **0.64** | 0 → **1.20** (0.08 / 0.59 / 0.52) | 0 → 0.127 | 2.35 → **4.10** | 3.92 → 6.45 | 13.1 → 8.7 |
| ELITE · bot | 1.041 → 1.111 | 49.6 → 44.5 | 123 · 16 · 4 → 89 · 42 · 9 | 17.4 · 66.2 · 16.5 → 29.9 · 42.9 · 27.3 | 0.232 (43.8) → 0.322 (54.8) | 0.66 → 0.78 | 0.54 → 0.74 | 0 → 1.15 | 0 → 0.110 | 2.36 → 3.98 | 3.91 → 6.39 | 13.0 → 8.9 |
| PRO · sagset | 1.056 → 1.175 | 47.3 → 41.3 | 0 · 39 · 46 → 0 · 27 · 36 | 43.1 · 44.2 · 12.7 → 52.4 · 31.2 · 16.4 | 0.289 → 0.341 | 0.70 → 0.73 | 0.47 → 0.56 | 0 → 1.00 | 0 → 0.155 | 2.55 → 4.37 | 4.07 → 6.74 | 11.7 → 8.3 |
| ELITE · sagset | 1.269 → 1.385 | 36.7 → 30.9 | 0 · 48 · 33 → 0 · 41 · 29 | 40.9 · 42.9 · 16.1 → 45.8 · 38.5 · 15.7 | 0.337 → 0.337 | 0.77 → 0.64 | 0.54 → 0.62 | 0 → 0.82 | 0 → 0.148 | 2.57 → 4.34 | 4.04 → 6.79 | 11.3 → 7.7 |

Spacing and cuts without the habit (PRO · bot): 0.835 → 0.834 points, rim 34.8 %, assists 0.246, screens set 0.65, cuts 1.21, the
same picks (40). "Cuts" counts the new reads' cuts; the open-lane read they replace was a flicker even before (1.5 % of off-ball frames, a
median run of 8 frames, never 30 — measured on 30 PRO possessions), and on the spacing spots it flickered far more (466 runs in 30
possessions, half of them 3 frames or fewer), which is why a man on the new reads no longer takes it.

The habit alone in 3v3 (spacing and cuts off): against the sagger their pull-ups PRO 44.2 → 53.3 %, ELITE 42.9 → 62.3 %; against the bot
(a crowder) their rim attempts PRO 17.0 → 19.6 %, ELITE 17.4 → 20.4 %; ROOKIE identical; points a possession PRO 0.824 → 0.792 / 1.056 →
1.085, ELITE 1.041 → 1.091 / 1.269 → 1.363.

**The fun band** (points a possession, every cell above): ROOKIE 0.45–0.81 before and after (every ROOKIE cell bit-identical); PRO
0.82–1.15 → 0.84–1.18 (the 1v1 crowder 0.93); ELITE 1.04–1.45 → 1.11–1.49. The largest single moves: 3v3 PRO and ELITE against the
patient sagger +0.12 (the habit's "shoot over the sag" plus the spacing), 1v1 ELITE against the patient crowder −0.08. **Costs, flagged:** their passes are picked off far more — PRO 8 → 41 in 600 possessions, ELITE 16 → 42 (more passes, longer ones to the
spaced spots, read by the release's swing lane; the cut pass itself has its own wider lane); and more of their finishes at the rim are
blocked (PRO 1 → 18) because they go to the rim twice as often. Stops per possession still fall (PRO 60.4 → 58.3 %). Feel-check on the phone: 3v3 PRO on defence — do the cuts read, and is the backdoor punishing enough
to teach you to stop denying? 1v1 PRO — sit off him for three possessions and watch the jumper come.

## lane/hoops-online (2026-12-08): couch play, pickup games, the bracket, the online prototype

Owner pick 8 Dec, "beat the 3v3 streetball benchmark", item 1. Group **Hoops · together** and **Online play**.

| Knob | Default | 0 = | What it is |
|---|---|---|---|
| `hoops.sideBySide` | **1** | today: one player | SIDE BY SIDE: two players on one screen in 1v1 and 3v3 (two pads, or a pad and the keyboard). Each presses A to sit; P1's A again tips off. P2 plays the rival (3v3: foe0, the man guarding P1, with two AI team-mates). A two-player game posts nothing and is never paid (the couch rule). Offered on the start card; `?sbs=1`. |
| `hoops.sbsShotClockSec` | 12 s | (new number) | Side by Side 1v1: P2 with the ball pulls up after this long (the AI rival's own clock is 6 s). |
| `hoops.lastFormOn` | **1** | today: no bracket | LAST FORM STANDING: a 4 or 8 team single-elimination bracket (rounds FIRST FORM, EVOLVED, FINAL FORM) at `/play/last-form` against the AI, and for friends from a party on a netd with `bracket1`. |
| `net.quickMatch` | **0** | today: no pickup button | FIND A PICKUP GAME on the 1v1 / 3v3 start cards: netd's queue (`/match`, `quick1`), verified adults only, bots fill after 20 s (1v1) / 30 s (3v3). Off until the owner says public matchmaking is wanted. |
| `net.predictLocal` | **0** | today: drawn as the world says | Prototype: a page that DRAWS the shared game leads its own player by its stick (speed × the lag its input has), eased and capped. Measured in docs/ONLINE-FINISH-PLAN.md §9. |
| `net.predictMaxM` | 0.9 m | (new number) | The prototype's cap on the lead. |
| `net.inputToRunner` | **1** | 0 = every page hears every page's buttons | netd-redeploy (2026-12-26): a page that draws a shared game addresses its input to the page that runs it. A game server with the December update relays it to that page alone; an older one ignores the address. Not used in 1v1's possession swap. Traffic: `docs/NETD-REDEPLOY-CHECKLIST.md`. |
| `net.orderedTakeover` | **1** | 0 = every drawing page takes over at once, settled by peer id | netd-redeploy (2026-12-26): the pages take a shared game over in seat order (the next one at once, each one further down 1 s later), and the newer hand-over always wins. A fix: `tests/online-play/takeover-order.test.ts`. Not seen on real devices. |

The feel panel's session gate keeps overrides off in online and party runs, so the two `net.*` switches are set in code for real games;
the lane's rig turns them on through its own seam (`scripts/probes/hoops-online/stage-entry.tsx ?feel=`).
## owner-picks-1208, 2026-12-08 (owner decision card v29, 12:48 UTC: a-sprint, a-layup, e-sharpen, e-retina, e-texlimit, e-ktx2)

Six owner picks, each applied as chosen; every number below is from → to and is also in docs/OWNER-DECISIONS.md "owner card v29".
Rig: the hoops-gap 1v1 (`drive.mjs ext` with `scripts/probes/anim-polish/polish-ext.mjs`, seed 7, PRO; "before" = the two old values
through `FEEL`, "after" = as shipped), the foot bench (`scripts/probes/anim-polish/foot-bench.mts`, headless), the phone rows' sweep
(`_perf-sweep.mts` through `scripts/probes/phase1-close/run.sh`, the zone page, SEED 7, RASTER 4, 6 game s). Pictures: session
scratch `owner-picks/evidence/` (left = before).

| Knob | From → to | Group |
|---|---|---|
| `anim.sprintStrideMps` (new, `StrideMatch.ts SPRINT_STRIDE_MPS`) | the capture's 4.57 → **3.7** m/s (0 or 4.57 = as before) | Anim · polish |
| `anim.polishHandReachM` | 0.2 → **0.26** m | Anim · polish |
| `render.phoneSharpen` | 0 → **0.15** | Render · edges |
| `render.highBackingMpx` | 0 → **3.7** Mpx (high tier only; a TV browser never) | Render · edges |
| `art.phoneKtx2` (new, `heroBody.ts PHONE_KTX2`) | **0, ships off** (the rows' rule; below) | Render · edges |
| `mobileBudget.json` `venice_hub` drawCalls | budget 66 → **67**, measured 66 → 67 | — |
| `mobileBudget.json` `adventure-story` textureMb | budget 120 → **48** (the owner's ~60; below), measured 100 → 36 | — |

### a-sprint: the dribbling sprint's stride (`anim.sprintStrideMps` 3.7)
The sprint states on a captured rig (drive, sprint dribble: the 78_06 capture) paced against 4.57 m/s, the capture's hip speed; at a
full sprint the feet glided (anim-polish's finding). They pace against 3.7 now: at the 1v1's 6.3 m/s the clip plays 1.71× instead of
1.38× (RATE_MAX 1.85). **The movement speed is not touched**: the hero's median sprint speed read 6.31 m/s in both runs.
- Foot bench (the 1v1 hero, straight dribbling sprint, planted travel while within 5 cm): 6.4 m/s 246 → **0.1** cm/s (leg pops 5 → 1);
  5.4 m/s 255 → **124** (12 → 4). The sweep: 4.57 / 4.2 / 3.9 / 3.8 / 3.7 / 3.6 / 3.5 / 3.4 read 246 / 244 / 253 / 159 / **0.1** / 86 / 109 / 64.
- 1v1 rig, the sprint segment, stance foot (within 3 cm) slide: **179.6 → 128.6 cm/s** on the pair that started in the same state
  (−28 %; planted 212 → 179); 142.5 → 95.3 on a second pair (started a hair apart). Stop from a sprint 19.9 → 17.7; the cut (its own
  run) 151.8 → 126.6. Defence, crossovers, jog and dribble: identical (their own runs). Pops on the sprint 4 → 3.
- **The bounce.** The dribble is locked to the stride, but the lock never bounces faster than `STRIDE_LOCK_HZ_MAX` 2 Hz (a tuned ball
  limit, not changed). At a full sprint the stride was already just under 0.5 s (0.485 s: the lock asked 2.06 Hz, capped), so the
  **bounce period at full sprint stays 0.50 s (measured 0.517 → 0.517 s)** while the stride goes 0.485 → 0.393 s: at full speed the
  ball now bounces about four times every five strides instead of once a stride. Below full speed the bounce follows the quicker stride:
  at 5 m/s 0.61 → 0.50 s. Because the ball meets the hand at other moments, a scripted 1v1 played differently from the sprint on (the
  possessions diverged): accepted on the card ("the bounce timing changes slightly"); the owner's feel test is the judge.

### a-layup: the guide hand's reach (`anim.polishHandReachM` 0.26)
The reach pulls a free hand onto a held ball, fully from half the reach (13 cm) and fading to nothing at 26 cm, eased and rate-limited
(3 cm a frame) as before. Measured, the guide hand's palm to the ball on every held frame:
- The layup that anim-polish measured (the guide hand 21–24 cm off): **it reaches now**, min 21.2 → **0.3 cm** (2 frames on the ball;
  p25 22.4 → 8.5).
- **Finding: other finishes hold the guide hand further out** — 29–64 cm in the isolated layup run (a different finish), 26–47 cm in the
  large-view pair — where 26 cm cannot reach (nothing changes there). The jumper's set: p50 22.9 → 19.8 cm, unchanged on the ball (12
  frames within 5 cm both).
- No new snap: the dribble-top palm gap 0.1 → 0.0 cm; the pop test on the hand moments (jumper 3 (1) → 4 (1), layup 21 (7) → 21 (6),
  crossovers 4 (1) → 5 (1)); the pull is still rate-limited to 3 cm a frame. **A catch is not on the 1v1 rig** (no passes): not measured.

### e-sharpen and e-retina
- `render.phoneSharpen` 0.15 (phones only): one full-screen pass and one draw. Re-measured, worst frame, upright · sideways, against
  each row's budget (the zone page on the merged release `12100d16` for the last three): `venice_hub` 62 · **67** (67, raised from 66 by
  the card), `onevone` 96 · 107 (126), `threevthree` 185 · **207 (208: one draw to spare sideways)**, `threepoint` 146 · 236 (264),
  `dunk` 81 · 130 (155). Meshes, texture, bodies and particles inside every row (3v3 86 / 98 meshes, 169 / 174 MB; 3-Point 97 / 103,
  161 / 173; Dunk 76 / 81, 202 / 220, 4 / 12 particles; Venice 50 / 65, 85 / 88). The rows not swept here (the other modes) get the same
  one pass and one draw; their rows have more headroom than these (`mobileBudget.json`), `assumption:` not re-measured.
- Same frozen frame, phone (390 × 844 at DPR 3), the sharpen off | on (`edge-shots.mjs`, the dev seam): detail energy on the hero's
  head crop 4.34 → **5.06** per px (+17 %), the jersey 4.31 → 5.06; the frame's draws 92 → 94. Pictures:
  `phone-sharpen-onevone-phone-{frame,jersey,hair,rim,court}-before-after.jpg`. (Seen in both: skin shows through the jersey's lower
  back on the kit body at this angle — not this lane's; for players-cc0 / the garment fit.)
- `render.highBackingMpx` 3.7: only the high tier (a desktop-class GPU, or Graphics: Quality) draws more than 2.1 M pixels. Phones (the
  mobile tier) and the desktop tier keep 2.1 M (`backingBudget`), and **a TV browser keeps 2.1 M whatever its tier** (new: Tizen, webOS,
  Android TV and the rest of controller-link's `TV_UA`; a TV put on Graphics: Quality would otherwise have taken it). Tests in
  `renderEdges.test.ts`. No GPU frame time can be taken on the rig (SwiftShader).

### e-texlimit: the story's texture row
`adventure-story` textureMb budget 120 → **48**, measured 100 → 36 (lane/adv-phone's whole-world sweep). **Flag:** the card said ~60, but
this table's own rule (`scripts/mobile-budget-tests.ts`: a budget is at most measured × 1.2 + 4 MB slack) allows at most 48 for a
measured 36 — 60 fails "a budget is a measurement, not a raise". 48 is the nearest value the rule accepts.

### e-ktx2: the kit bodies' full-size KTX2 phone files (`art.phoneKtx2`, ships 0)
Built with the art pipeline's KTX2 step (`npx tsx scripts/art/lod-build.mts --phone-ktx2`; the encoder moved unchanged into
`scripts/art/ktx2Map.mts`, shared with the LOD build, whose self-test passes): `public/models/candidates/fel-kit-{male,female}.mobile-ktx2.glb`,
11 maps each at the kit file's own size (skin 2048², hair, eyes, shoes and clothes 1024²; ETC1S colour, UASTC normal), 3.1 / 3.2 MB.
GATE 0 in `heroBody.test.ts`: nodes, skins, inverse binds, every vertex attribute, indices, morph targets and materials are the kit
file's; every map KTX2 at the kit file's size. Derived from the CC0 MakeHuman kit bodies (credits entry `models/candidates/`).
- Phone row `onevone`, with it on: the GPU's real texture memory **132 → 126 MB** (the compressed maps at their block rate), but the
  rows count every map at 4 bytes a pixel (`texMb`, the table's basis), and on that count the row reads **132 → 161 MB against 156**.
  Draws, meshes, bodies and particles unchanged. **So it ships off** (the card's rule: on only if the texture rows stay within their
  limits). **Owner's call:** count compressed maps at their real rate in the phone rows (the runtime PerfMonitor already does,
  `textureBytes.ts`), then turn it on; or keep the halved maps.
- The close-up (the camera parked 0.9 m from the head, phone, two loads with the knob 0 | 1; they cannot share one frozen frame, so the
  pose differs slightly): the runtime's own counter reads **136 → 124 MB** on that frame; by eye the eye maps read cleaner, the skin is
  **not clearly sharper** (ETC1S at quality 128 gives back part of what the doubled size gains). Pictures:
  `phone-closeup-face-ktx2-before-after.jpg`, `phone-closeup-frame-ktx2-before-after.jpg`. So the second condition (a sharper frozen
  frame) is not met clearly either; a UASTC colour encode would hold more detail for a larger download (not built).
- Not changed: the phone texture cap (a KTX2 map never passes through the path it wraps); the dunk's prefetch list and
  `hoops-phone-budget-tests.ts` still name today's `.mobile.glb` (they follow if the knob ships on).

## city-shell, 2026-12-08 (WORLD-LOCATIONS-SPEC phase C1 "the city shell"; owner card 2026-12-08, every recommended option; group "City · shell")

**What you can do now** (unlisted `/play/city`, linked from no menu, noindex):
- Arrive on Crossroads Court's square (a first visit), at a stop (`?at=<stop>`), beside a place you left (`?spot=`), or where you
  last stood (the last position, local only; a position you could not stand on falls back to the nearest stop).
- Walk the whole city on foot: Venice as built is its west side (same coordinates, courts, watchers, court life, boat, Lamplit Gate,
  sound and art: all Venice's own code); its park opens east on one seam street into the Commons; every other district is a streamed
  placeholder shell in its colours from §2.2 — streets on every piece edge, massed blocks with windows, lamp posts, trees, a name
  board over each district's street; the edges drawn (sea west, the harbour south, bluffs north, hills east, the mountain past
  Highpine) and never walked.
- Crossroads Court: the stone square, the fountain, the gate ring of three arches. **The Stonerise gate** (lit) opens the story by
  the Play tab's own Story door route (`/play/adventure`; nothing in the story changed); the two dark arches open nothing yet (C2).
  **The Map Stone** opens the map.
- A Venice court in the city opens its game told it came from the city (`?from=city&spot=`); the end screen and the game's Leave
  come back to the city beside that court (`fel.city.return`, the end screen's `city` branch beside `venice` and `coast`).
- **The map** (the Map button, M, or the Map Stone): every district, Venice's courts, the gate ring and you; tap a stop and you are
  there (fast travel, 13 stops). **Modes** tab: the Play shelf, every listed mode one tap to its own page.

**How it is built.** `CityMode` is the Venice hub itself, through a new `HubExtension` seam in `VeniceHubMode.ts`
(`makeHubMode(ext)`: the city's world round Venice's, its arrival, its view and walk-ups; with no extension every hook is skipped,
so `/play/venice` runs exactly as before). Data in `lib/adventure/city/` (`cityLayout`, `cityBlocks`, `cityWorld`, `cityView`,
`cityReturn`, `cityUi`). The far city is ONE mesh, the landmarks ONE mesh (out of the haze), the near rings (phone 3 × 3 full,
5 × 5 for windows; desktop 5 × 5 / 7 × 7) the facades, lamps, trunks and signs, rebuilt once per 64 m walked (hysteresis 6 m).
Venice unloads too: its whole scene is hidden past 360 m from its park (back inside 320 m). The walkable world is bucketed by
piece (a few thousand solids; Venice's own pieces still scanned in place, only inside its park). No file loaded: vertex colours, and
two painted textures (the 64² window tile, the 1024 × 512 sign atlas, 2.7 MB) made only once a city piece is near.

**Knobs** (all new, group "City · shell"):

| Knob | Ships | 0 = |
|---|---|---|
| `city.shellOn` | 1 (the unlisted route only) | `/play/city` shows "Lanternside is coming soon" and the way to Venice |
| `city.streamOn` | 1 | every piece near at once, Venice never unloaded (the measuring control, not a way to play) |
| `city.phoneParkQuiet` | 1 | on a phone in Venice's park the far city and landmarks are drawn too (2 draws over Venice's row) |

**Phone numbers** (the mobileBudget profile through the esbuild page, `scripts/probes/city-shell/perf.sh`, worst frame per run):

| Where | Upright draws / meshes | Sideways draws / meshes | Texture MB | Bodies |
|---|---|---|---|---|
| Venice today (`venice_hub`, 3 rounds) | 61 / 41 | 66 / 50 | 85.2 | 1 |
| The city at Venice, before `phoneParkQuiet` (round 1) | 63 / 43 | **68** / 52 | 85.2 | 1 |
| The city at Venice, shipped (2 rounds) | **61 / 41** | **66 / 50** | 85.2 | 1 |
| The square (Crossroads), Venice not unloaded (round 3) | 47 / 19 | 75 / 58 (403 k verts) | 87.8 | 1 |
| The square, shipped | 39 / 17 | 45 / 22 (68 k verts) | 87.8 | 1 |
| Soundcheck Row (Venice 306 m off: still drawn) | 46 / 19 | **76 / 56** | 87.8 | 1 |
| Hearth Market | 39 / 16 | 40 / 16 | 87.8 | 1 |
| Floodlight Hill | 39 / 16 | 44 / 20 | 87.8 | 1 |

New row **`city`**: measured = budget = 76 draws, 56 active meshes, 88 MB, 0 particles; bodies 1 (budget 2, as venice_hub's).
Proposed limits for the owner (the spec's §5.8 city row is ≤ 450 / 300 / 200 MB / 12 bodies; the shell is far inside it): keep the
row at the measurement until C2's doors add content, each phase re-measures it. `venice_hub` is untouched: Venice inside the city
draws Venice's frame exactly. **Flag:** the JS frame time on this rig is box noise today (Venice alone read 33–87 ms p50 across
the day's rounds; the city at Venice read within 2–8 % of Venice in the same round); a real-phone walk is the judge.

**Flags and assumptions.**
- `assumption:` the city is 21 × 17 pieces (1.34 × 1.09 km), not the spec's "about 21 × 16": the spec's sketch is not to scale and
  its district stacks do not add up; every district keeps its tabled size. A **Lantern Line Yard** (the sketch's "south yard",
  4 × 2) fills the gap under Hearth Market. Every number is a first-cut layout size (`[TUNE]`), not a tuned feel number; no tuned feel
  number was changed.
- `assumption:` the last position is saved as a position (`fel.city.pos`, localStorage) as the brief asked, though ADVENTURE-PLAN
  saves named spawns: it is checked against the world on load (never inside a building, a wall or the sea) and falls back to the
  nearest stop.
- `assumption:` fast travel puts the player there with the movement sim's own `warp` (A2's substitution landing), the field the
  combat sim owns; Venice and the city run no combat.
- The Stonerise gate's story says "Back to Play" on its way out (its own exit, unchanged): a `from=city` branch in
  `storyDoor.storyExitFor` is a one-line change for the story's owner (C2). The browser's Back lands at the gate.
- The boat and the Lamplit Gate in the city still come back to `/play/venice` (their own doors). C2: route them to the city.
- No "Play with your party" on the city's court cards yet: the party's return reads Venice's activity line. C2.
- Venice's beach umbrellas and bike racks (`art.veniceProps`, no collider) stand on the seam street's sand: the street runs through
  two of them (seen in the east-looking pictures). Not moved: Venice's art is the env-venice lane's.
- Venice's thickened haze (`look.zoneHaze`) is the city's too: past ~400 m everything is haze colour, so the landmarks are drawn out
  of the haze; whether the city wants its own thinner air is a look call for env lanes.
- Scan lists extended, not relaxed: `pausedLayer.scan.test.ts` (+ the city's page, a third host without a splash), `floatStick.test`
  (+ city), `registry.drift.test` (+ city as dev-only), `input-contract-tests` (+ the city route's GameShell exemption),
  `MASTER_MODE_LIST.md` regenerated.

**What C2 needs.** The doors (hoops first: the Commons Courts, Blossom Park, the Lantern Gym), the two dark arches, the story's way
back to the city, the boat's and the Lamplit Gate's way back to the city, the party seat on the city's courts, Lantern Line Central
and the "Go to" toggle that walks you there, the art agent's district kits in place of the placeholder massing, and the City chip
on Play once the owner has walked it on a phone.

Evidence (lane scratch `city-shell/evidence/`, left = Venice today, right = the city): `overview-desktop.jpg`,
`from-venice-looking-east-desktop.jpg`, `street-{crossroads,soundcheck,stormside}-desktop.jpg`, `stonerise-gate-desktop.jpg`, and
the same on a phone (`*-phone.jpg`; `from-venice-looking-east-phone.jpg` is identical on both sides by design: city.phoneParkQuiet).
The top views are drawn straight down and flipped east-west for the page (the engine is left-handed), so north is up, the sea left.

## hoops-sound-2, 2026-12-14 (owner pick 2026-12-08, queue item 4 "beat the 3v3 streetball benchmark": court music and play-by-play; group "Hoops · sound"; the owner has not heard these yet)

Five new knobs, all NEW numbers (no tuned number was changed):
- `hoops.courtMusicOn` 1 (**ships ON, flagged**): the court music in 1v1, 3v3, 3-Point and on the Last Form Standing bracket page. 0 = as
  before (the crowd, and the creator soundtrack's bed).
- `hoops.courtMusicDb` -17 dB (first cut -15, lowered after measuring; see below): the music's level on the MUSIC bus.
- `hoops.courtMusicMomentDb` -9 dB: the dip on a poster, an alley-oop or a big call (1.2 s).
- `hoops.pbpOn` 1 (**ships ON, flagged**): the booth's play-by-play. Its lines are not recorded yet, so today it is captions on the CC
  chip for the story calls (first bucket, lead change, tie, run, drought, cut, game point, the clock, the result, the bracket round,
  evolutions, the rule card), shown after the MC has spoken; the play calls wait for a rendered take. 0 = as before.
- `hoops.pbpNoRepeatPoss` 12: no booth line again inside this many possessions (the booth stays quiet rather than repeat itself).

The mood (`courtMood.ts`, all new): CALM before the tip and after the result (the top rolled off at 1500 Hz); GROOVE in play; BUILD
when the margin is 3 or less and a side is past 60 % of the target or under 60 s on the 3v3 clock (or the hot hand is at hot or more);
CLUTCH at game point or the last 20 s of a close 3v3; a blowout (8 or more) stays at GROOVE. A rise lands on the next bar, a fall
waits 4 bars. Grooves: Venice 92 bpm, Blossom 86, Orbit 100, Canopy 88, Rooftop 84, the bracket 96.

Measured (`scripts/probes/hoops-sound-music/`, rendered offline through SoundKit's own graph, EBU R128 at the limiter): the GROOVE
-24.5 LUFS against the MC's -12.1 (12.4 LU under; it was -22.6 at -15 dB); CALM -30.3; BUILD and CLUTCH add parts, not level (+0.1 LU);
true peak never above -1.9 dBTP in a stretch. Under each MC line the music steps down about 9 dB (the voice duck), and the dip adds 9 on
a big play. A phone plays the lite arrangement: about half the Web Audio nodes at every level (CLUTCH 66.5 -> 32.5 nodes/s), the same
loudness (within 0.4 LU). The kit is 104 KB to fetch, about 0.7 MB decoded with the noise buffer. No mobileBudget row moves (no mesh,
texture, body or particle). Booth: 436 lines over 61 events; 40 simulated games in a row on one device: shortest gap between two
hearings of a line 12 possessions, 4.8 % of calls a line from the game before, 2 calls skipped because every line was resting.

Flags and assumptions:
- `assumption:` there is no reduced-audio setting in the app; the reduced-motion setting caps the music at GROOVE (no clutch pad,
  riser or hook).
- `assumption:` the kids rule is the creator soundtrack's: the court music is silent for a visitor under the age line (the age-block
  cookie or storage key). The booth's lines are clean (the voice script's rules) and name nobody.
- `assumption:` a phone (the lite arrangement) is a coarse pointer or four cores or fewer.
- `assumption:` the play-by-play stays silent on a play call until a take is rendered, so the MC and the booth never call the same
  bucket; once rendered, a booth take on a play replaces the MC's line for that play.
- The result's booth caption waits for the MC's own result line (the runs stop ticking THE MIC once the game is over, so it rides a
  timer, at most 6 s).
- The court music holds music focus, so the creator soundtrack's bed fades while it plays and comes back when it stops.

Feel-check: 1v1 at Venice to 11; let it get close late (the hats and the ghost kicks come in), reach game point (the pad and the riser),
win (the sting). 3v3 on the Rooftop under 20 s. The MIX panel (hoops): MUSIC and PLAY-BY-PLAY sliders.

## env-bake, 2026-12-08 (owner pick 2026-12-07: "Baked light + shadow: pre-computed soft light and shadow in corners, under props and between buildings (baked lighting and ambient occlusion), plus reflections that match each place … cheap on phones because it's computed once"; group "Art · bake")

Two NEW knobs, both ship **2** (every tier); each 0 is today exactly (no file fetched, no material touched). Mounted once per load by the
light rig (`LightRig.captureVenue`, beside art-courts) for the three worlds with a bake: the Venice hub (`venice_hub`), Stonerise / World 1
(`adventure`, the World 1 square only) and the Sanctuary (`sanctuary`). Code: `lib/babylon/scene/artBake.ts` (runtime),
`artBakePlan.ts` (worlds, knobs, the trace maths; tested), `artBakeCapture.ts` (the offline capture; never loaded by the game: imported on
demand behind the dev / agent-run gate), `scripts/art/bake-light.mts` (the bake). Files: `public/art/bake/<world>/`.

- `art.bakeAo` **2, new** (`artBakePlan.ts` `ART_BAKE_AO`): the baked light.
  - **How it is made (offline, once per world and tier).** The real world loads on the rig (the world lanes' static pages, the shipped
    knobs, the bake's own knobs at 0); its still scenery (not bodies, effects, water, glass, cut-out leaves or anything that moves; World 1
    and the Sanctuary by a keep-list, because their monsters and creatures are plain meshes) is rendered straight down into two height
    fields — every still thing, and the floor layer alone. A Node script then traces, per texel, how much of the sky the surroundings hide
    (horizon-based ambient occlusion: 24 directions, out to 14 m, quarter-turned per texel and blurred so a pole casts a soft halo, not a
    star) and packs one RGBA map: **R** the floor's light (corners, between buildings, and under a thing by its clearance: a bench dark, an
    arch or a tree's crown a light shade), **G** the tops of things, **B** a wall's light 2 m up (an alley, a court's side), **A** the
    floor's height. KTX2 (UASTC + zstd, mipmapped). Control printed by the bake: every floor slab's centre reads its own top in the field
    (a flipped or shifted field fails it).
  - **How it is drawn.** One material plugin per scenery material reads the map by the pixel's world position (no UV, no draw, no mesh:
    one texture fetch). Floors take R, the tops of things G, walls a contact gradient at their foot (as dark as the floor beside it, at least 0.45, rising to 1 by 1.1 m) times B, fading out by 11 m up. The map is RELATIVE to each world's open ground (divided by its 90th percentile), so open ground keeps the light the world's own lane tuned and only what is hidden darkens. In PBR
    it darkens the sky's fill and the image-based fill fully, the direct light by 0.8 of it, reflections by 0.6 (specular occlusion);
    StandardMaterial (the Sanctuary's phone surfaces) the lit colour. Only the meshes the map was traced from are lit by it; it stands
    down by itself when any of the world's scenery knobs (recorded in the manifest) differs from the bake (a prop turned off would leave
    its shadow), and a test holds the shipped knobs to the bake's, so a lane that changes one re-bakes.
  - **Why this way** (the brief's options): vertex AO cannot hold a corner on code-built boxes and planes (a 30 m floor has four
    vertices); a ray-cast per mesh in Node needs the meshes (they exist only in the running scene) and UVs (the pieces have none); a
    classic lightmap needs a second UV set. The height-field route gets the corners, the alleys and the floor under things from one
    capture and costs a phone one texture fetch a pixel. Its limit: a wall's face is lit by the floor beside it (a 2.5-D map), so an
    overhang's underside and a room's ceiling are not traced — none of the three worlds has an interior.
  - New look numbers (`BAKE_LOOK`, `AO_CONTRAST`): strength 1 (phones 0.95), the wall's foot the floor's light beside it (at least 0.45) rising to 1 by 1.1 m, the wall's light
    fading out between 2.5 and 11 m, direct share 0.8, specular 0.6, the traced value at contrast 1.6 (a contact shadow reads on a small
    screen); the trace's 24 directions, 14 m reach, 0.3 m floor blur. **Flagged**: the owner's eye is the judge.
- `art.bakeReflect` **2, new** (`ART_BAKE_REFLECT`): each area's own reflection. Per area one picture of the place, taken offline on the rig
  from chest height (the art-courts venue capture's rule, `VenueReflection.probeCaptures`, done ahead of time), prefiltered (GGX) there and
  shipped as a Babylon `.env` (desktop 128 px faces, phones 64). The shiny materials — PBR at roughness ≤ 0.5, metal, or clear-coated, with
  no reflection of their own (the sea, the pond, the hoops, the fences and poles, World 1's iron) — reflect the nearest area's picture
  instead of the mood's 64 px gradient; the area follows the camera (checked four times a second, swapped only when it changes). Nothing is
  captured on the device, so the phone — where the live capture never completes (art-courts' finding) — gets it too. Areas: Venice courts
  and beach; World 1 causeway, field and arena; the Sanctuary garden.

**No gameplay change.** No mesh, collider, walk, trigger, camera or tuned feel number is touched; the bake reads the scene and the runtime
only adds a material plugin and swaps a reflection. Lane adv-phone's story speed lines, merges and culling are untouched.

### env-bake, measured (2026-12-14, after the machine was replaced; the lane re-checked on the merged release `00dceb69`)

**What the re-check found, and what changed.**
- **World 1's open ground was dimmed by the area reflection, not by the baked light.** Its grass, cliffs and paving carry
  metallic 1 / roughness 1 as *multipliers* over a rough map (`metallicTexture`), so `wantsAreaReflection` read them as metal and
  swapped in the area's picture, whose image-based fill is darker than the mood's: on the same frozen desktop frame (field) the open
  grass read 0.868 of before and the path 0.918 with the reflections alone, 1.000 / 1.000 with the baked light alone. Fixed: a
  material whose gloss comes from a map counts as shiny only by its clear coat (test in `artBake.test.ts`). After: field grass
  0.999–1.000, path 1.000, causeway grass 0.99; only the arena's grass under a tree's crown darkens (0.87, the intended shade). Also:
  where a world names its scenery (World 1, the Sanctuary) only that wears the area's picture (their creatures are plain meshes).
- **The Sanctuary is not clearly better: `art.bakeSanctuary` NEW, ships 0** (the garden as before; 1 desktop and TV, 2 phones too).
  On the rig with it on, the open meadow read 0.77–0.81 of before at the gate on desktop and 0.67–0.93 on the phone (the grass tufts
  are traced as props, so open grass reads as "under things"), the hillsides darkened (the horizon trace reads a slope's own hill as
  cover) with a dark ring round the big hillside tree, and the sleeping beds under the shelter wore dark rims (their foot is the dark
  floor under the roof). Next, for a re-bake: leave the grass tufts and flowers out of the capture, trace a slope against its own
  normal, and floor the contact under a roof. Venice and World 1 keep both parts on (2).
- **Venice, flagged for the owner's eye:** the pier's deck reads 0.91–0.93 of before, in soft blotches on the phone (0.46 m texels):
  the top-down capture lands some texels in the 2.5 cm gaps between planks, so the deck reads as pitted. Open sand 0.985–0.99,
  the courts' run 1.00; the floor under benches, the pier, the umbrellas and the planters darkens as meant.
- **No body wears the bake:** the player's body pixels on the phone pier frame 0.998 of before, World 1's partner 1.000 (desktop
  field, after the fix). On→on2 (the switch restores itself) at most 1.2 % of pixels moved by > 8 levels, every frame.

**The phone rows, before (every Art · bake knob 0) → after (as shipped)**, each world by its own row's method (`scripts/probes/env-bake/perf.sh`,
SwiftShader, DPR 3, 4× CPU, `?perf=off`, one round; the counts are the scene's own, the times the rig's):

| World (row, budget) | Orientation | Draws | Active meshes | Texture MB | Frame |
|---|---|---|---|---|---|
| Venice (`venice_hub`, 67 / 65 / 88 MB) | upright | 54 → 54 | 31 → 31 | 85 → 87 | JS work p50 21.7 → 34.7 ms (the ON side ran first, cold) |
| | sideways | 62 → 62 | 42 → 42 | 85 → 87 | JS work p50 23.5 → 23.0 ms, p95 45.6 → 39.1 |
| World 1 (`adventure-story`, 86 / 52 / 48 MB; whole-world sweep) | upright | 69 → 66 | 39 → 39 | 36 → 37 | 323 → 323 frames in the same sweep |
| | sideways | 66 → 66 | 39 → 39 | 36 → 37 | 350 → 355 frames |
| Sanctuary (no row; the Adventure bar 450 / 300; gate off → on) | upright | 287 → 280 | 105 → 105 | 81.5 → 82.0 | p50 157 → 172 ms |
| | sideways | 324 → 309 | 159 → 159 | 81.5 → 82.0 | p50 163 → 183 ms |

No draw is added (a material plugin, a reflection swap); a world's map and its area pictures cost 0.5–2 MB on the rows' RGBA count.
Venice's 87 MB sits 1 MB under its 88 budget: the tightest row; nothing raised. The Sanctuary's frames run about 10 % slower with
its gate on (the rig's software GL; another reason it waits). `scripts/{mobile,city,venice-hub,perf}-budget-tests.ts`: green (gate below).

Evidence (left = off = before, right = on; the same frozen frame, three spots a world, desktop 1024×576 and phone 390×844 DPR 3):
`<scratch>/env-bake/evidence/<world>-<desktop|phone>-<spot>-off-vs-on.jpg` (venice gate / run / pier, stonerise causeway / field /
arena, sanctuary gate / plaza / shelter, the Sanctuary's with its gate on) and the two `…-BEFORE-reflection-fix.jpg` of World 1.

## hoops-powers (lane/hoops-powers, 2026-12-14): forms, evolutions, rule cards; g-3v3shots

Owner queue 2026-12-08 item 2 ("beat the 3v3 streetball benchmark": star players with real strengths and weaknesses, a
signature power that charges and runs ~30 s, a house rule each game) and owner card v31 g-3v3shots. The benchmark is a quality bar
only: every name below is Final Evolution Lab's own.

**The five forms (archetypes), their evolutions and the counters.** Each form leans the builder ratings (`formRatings`, ×
`hoops.evoFormK`); the AI's form trades are small and average to neutral (evolutions.test "the AI forms trade, they do not tilt").

| Form | Strengths | Weaknesses | Evolution (24 s) | Counter |
|---|---|---|---|---|
| MARKSMAN | widest jump-shot green, deep range | soft at the rim, slow feet on defence | APEX SIGHT: jump-shot green ×1.35 | HAND IN THE EYES: a contest from in front at 0.45+ shuts it for that shot |
| SLASHER | fastest first step, finishes through contact | streaky jumper, gambles on defence | FAST TWITCH: speed ×1.08, finishes take 35 % less contest | WALL UP: a set defender in his path takes the shrug away; a charge drawn ends it |
| ANCHOR | longest reach at the rim, strong inside | slow up the floor, loose handle | TITAN SHELL: block reach +0.25 m, +0.15 contest in the paint | PULL HIM OUT: it only holds inside 3.5 m of the rim |
| STOPPER | quickest slide, longest poke | cold jumper, loose handle | MIRROR SKIN: slide ×1.1, poke ×1.2, +0.15 contest on his man | MOVE THE BALL: every completed pass peels 5 s |
| CONDUCTOR | tightest handle, best reads | weak finisher, beaten on defence | HIVE LINK: mates' green ×1.25 off his pass, passes 35 % harder to pick | TRAP THE BALL: two men on him peel 6 s; a steal ends it |

Any evolved player stripped or blocked is KNOCKED BACK 6 s. The meter (0–100) fills from his own good plays (make 12, three 18,
dunk 18, assist 14, block 22, steal 20, stop 6, charge 22) and 35 % of his mates'; it never drains on a miss. Full, he evolves when he
chooses (pad L3, keys V, a tap on the EVO chip). AI by tier: ROOKIE charges ×0.6 at half strength and evolves late; PRO ×0.85 at
0.8 on the right end; ELITE ×1, full strength, held for a close game. **Earned in play only**: evolutions.test checks the module
imports nothing from the wallet, store or economy.

**The hot streak (MomentumBus) and the evolution: decided, not stacked.** The streak stays the one channel for good plays and is
the evolution's accelerator (my team charges ×1.15 warming, ×1.3 hot, ×1.5 on fire). While evolved, the streak's shot multiplier
(0.94–1.10) is held at 1 on the skill-shot path: the evolution is the buff then, and it is the one you can see. The team overdrive
keeps its own role (speed/turbo); a Fast Twitch body takes the larger of the two speed scales, never their product.

**Rule cards** (one per game, seeded so every page agrees; shown before the tip; a READY-screen switch turns them off; never in a
staked, challenge, ladder or ranked run): LONG RANGE (threes 4), RIM QUAKE (dunks 4), ONES AND TWOS (1 and 2, 3v3 to 15), SHORT
GAME (two-thirds the target), EVOLUTION SURGE (charge ×2), PRIMORDIAL START (everyone tips off ready), LOCKDOWN NIGHT (stops charge
×3), HOUSE RULES (the game as it is, half weight). **Per round:** a Last Form Standing bracket game (`?cup=&m=`) deals from the cup's
own seed and that match's round (`evoCourt.bracketGame` via `lastFormStore.cupGameOf`), so each round has its own card and a replay
deals the same one; any page can also pass `?round=`.

**Draws.** No new mesh, particle system or material: the hero's ring recolours (`PlayerRing.setTint`), an evolved shot reuses the
existing ball trail in the power's colour (`applyTrail(.., hex)`), and everything else is HUD (DOM). Not re-measured on the phone rig (see the assumption below).

**Net (host-authoritative, serialisable).** The running page owns the court (`EvoCourt`); clients only draw. HUD fields on the
snapshot: `ruleCard` (card id), `evo` (`EvoSquad.toNet`: every member's meter, time left and fires), `evoUs` / `evoThem` (the
side's lines; `lib/net/perspective.hudForSide` swaps them for the other side's page), and the private `evoMe*` (`evoMe`, `evoMeK`,
`evoMeOn`, `evoMeReady`, `evoMeForm`, `evoMeColor`, `evoMeTrait`, `evoMeRally`; in `PRIVATE_HUD`). Input: `Intent.evolve` (an
L3/V edge) rides `packIntent` like every other intent key. Side by Side: P2's man is a person (`EvoCourt.seatHuman`): his L3 evolves
him, the AI read and form trade stand down, his power runs at the hero's strength.

**Knobs** (group "Hoops · evolutions", all new; each one's 0 / 1 is the game before):
`hoops.evoOn` 1, `hoops.evoSec` 24 s, `hoops.evoChargeK` 1, `hoops.evoAiOn` 1, `hoops.evoFormK` 1, `hoops.evoPowerK` 1,
`hoops.evoRallyK` 1 (no rally), `hoops.ruleCardsOn` 1.

**g-3v3shots (owner card v31: "Turn on in 3v3 too (measure first)").** Headless 3v3 sim (`scripts/probes/hoops-powers/powers-sim.mts`,
the game-ai-teams possession model; its control matches teams-sim's 0.835 at PRO), seeds 7 11 13 17 23, 600 possessions a tier.

| Rival offence ppp | `shotOdds3v3` 0 | `shotOdds3v3` 1 | fun band |
|---|---|---|---|
| ROOKIE | 0.449 | 0.368 | 0.45–0.81 |
| PRO | 0.834 | 0.755 | 0.84–1.18 |
| ELITE | 1.110 | 1.019 | 1.11–1.49 |

| Hero ppp (select / odds) | 0 / 0 | 1 / 0 | 0 / 1 | 1 / 1 |
|---|---|---|---|---|
| ROOKIE | 1.011 | 1.011 | 1.003 | 1.003 |
| PRO | 0.963 | 0.963 | 0.960 | 0.950 |
| ELITE | 0.925 | 0.925 | 0.913 | 0.903 |

**Shipped `hoops.shotSelect3v3` 0 → 1** (flag): it changes which shot the hero takes, not how often it goes in (hero ppp identical at every
tier; PRO's jumpers 21.7 % become pull-ups 7.2 % + pull-ups across 13.1 %); the rival's ppp does not read it. **`hoops.shotOdds3v3`
stays 0**: on, it drops the rival's offence out of the band at every tier (PRO 0.834 → 0.755). knobs.test's pin now reads 1 with the
measurement in its comment (changed, not relaxed). g-behind untouched (40 %).

**Balance: evolutions on vs off** (same sim, same seeds; the player's side as the mode fields it: one person, form rotating with the
seed, two PRO mates on the AI's read).

| Rival offence ppp | off | on | seed range on | evolved poss | fires / player / 100 poss | band |
|---|---|---|---|---|---|---|
| ROOKIE | 0.449 | 0.435 | 0.412–0.460 | 7.5 % | 1.33 | 0.45–0.81 |
| PRO | 0.834 | 0.904 | 0.850–0.977 | 27.2 % | 5.44 | 0.84–1.18 |
| ELITE | 1.110 | 1.082 | 0.960–1.177 | 32.7 % | 6.72 | 1.11–1.49 |

| Hero ppp | off | on | evolved / not | evolved poss |
|---|---|---|---|---|
| ROOKIE | 1.011 | 1.035 | 1.095 / 1.010 | 29.0 % |
| PRO | 0.963 | 0.925 | 0.890 / 0.938 | 27.8 % |
| ELITE | 0.925 | 0.898 | 0.928 / 0.886 | 28.0 % |

| Bot v bot game, 300 games a tier | ppp off → on | close games (≤ 3) off → on | lead changes / game | comebacks from 6 down | fires / player / game |
|---|---|---|---|---|---|
| ROOKIE | 0.421 → 0.417 | 22.3 → 22.3 % | 1.92 → 1.87 | 14.3 → 12.0 % | 0.45 |
| PRO | 0.864 → 0.837 | 23.0 → 22.3 % | 1.33 → 1.31 | 13.0 → 12.3 % | 1.09 |
| ELITE | 1.100 → 1.113 | 27.7 → 23.7 % | 1.25 → 1.20 | 9.7 → 7.0 % | 1.01 |

Read: PRO's rival comes up into its band (0.834 was just under it). ROOKIE and ELITE move −0.014 and −0.028, inside their seed spread,
and their powers-off numbers already sat on the floor; **flag for the owner's eye, not hidden**. The close-game swing is small at
ROOKIE and PRO and −4 points at ELITE. A 100-game first pass read PRO close games 29 → 16 %; at 300 games it was 23.0 → 22.3, so the
first read was noise.

**The rally knob, measured and left off.** `hoops.evoRallyK` 1.5 (a side 6+ down charges ×1.5, the chip says RALLY): close games
ROOKIE 26.0 %, PRO 23.0 %, ELITE 24.7 %; comebacks 17.3 / 11.3 / 8.0 %. At PRO it moves nothing, so it ships at 1 (off) for the
owner to feel.

**Rule cards at PRO, evolutions on, 100 games each:**

| Card | ppp | close games | lead changes | comebacks | fires / player / game | evolved plays |
|---|---|---|---|---|---|---|
| HOUSE RULES | 0.822 | 16 % | 1.20 | 12 % | 1.10 | 30.6 % |
| LONG RANGE | 0.825 | 15 % | 1.19 | 14 % | 1.09 | 30.6 % |
| RIM QUAKE | 0.866 | 17 % | 1.36 | 13 % | 1.03 | 30.6 % |
| ONES AND TWOS | 0.434 (1s and 2s) | 62 % | 1.81 | 0 % | 1.60 | 33.3 % |
| SHORT GAME | 0.835 | 29 % | 1.01 | 6 % | 0.42 | 19.2 % |
| EVOLUTION SURGE | 0.867 | 18 % | 1.47 | 13 % | 2.13 | 53.1 % |
| PRIMORDIAL START | 0.840 | 25 % | 1.40 | 13 % | 2.00 | 36.6 % |
| LOCKDOWN NIGHT | 0.865 | 24 % | 1.45 | 11 % | 2.07 | 50.0 % |

LONG RANGE, RIM QUAKE, ONES AND TWOS and SHORT GAME ran before the AI form trades were evened out (the rest after); the differences are inside the
sample's noise at 100 games. LONG RANGE barely moves the sim because the AI takes almost no threes (0.2 % at PRO). It is the person's card.

**Flags and assumptions.**
- Flag: `hoops.shotSelect3v3` 0 → 1 (above). Evolutions (`hoops.evoOn` 1) and rule cards (`hoops.ruleCardsOn` 1) ship ON, with the
  numbers above; 0 on either is the game before.
- Flag: the AI form trades are this lane's own new numbers (not owner-tuned). Their jumper factors average to 1: marksman 0.85,
  slasher 1.1, anchor 1.05, stopper 1.05, conductor 0.95. A first cut (slasher 1.15, anchor 1.1, stopper 1.12, conductor 1) averaged 1.044 and tilted ROOKIE down.
- Flag: the evolve banners for other players are short ("MATE: HIVE LINK", "THEM: APEX SIGHT — HAND IN THE EYES"). The rig's picture
  clipped the old 52-character line; a test holds every banner to 36 characters.
- `assumption:` mates evolve as PRO (strength 0.8, the AI's read), whatever the opponent tier.
- `assumption:` the streak's shot multiplier is held at 1 only on the skill-shot path (`heroSkillVerdict`); the dice-off path keeps
  `mbus.multiplier()` (pinned by HoopsMomentum3v3.test).
- `assumption:` a remote person on a mate seat online is evolved by the AI's read (the host owns the court). Side by Side's P2 is the
  one second person this lane seats.
- `assumption:` an online party cup deals off the net room's seed at round 0; `cupGameOf` does not read online cups, so the host
  would have to pass `?round=` for a per-round card online.
- `assumption:` `shotSelect3v3` also gates the drive's euro and runner reads; the sim does not model those, so they are unmeasured.
- `assumption:` the rival sim charges the other end of the floor (not played there) as a coin flip between a stop and a make.
- `assumption:` no phone draw re-measure was run for this lane. The VFX adds no mesh, material or particle system (a ring recolour, the
  existing trail recoloured, DOM HUD), so the 207/208 sideways count is not expected to move.

**Evidence** (lane scratch `hoops-powers/evidence/`, real stages bundled by `scripts/probes/hoops-powers/build.mjs`, headless Chrome with
swiftshader at about 1 fps on the shared box): `strips/01-select-strengths-weaknesses.jpg` (the READY card for each form, and the
rule-card switch), `02-rule-card-reveal.jpg`, `03-evolve-by-L3.jpg` (the chip goes READY → ON on the pad's L3), `04-powers-firing.jpg`,
`05-counters.jpg`, `06-old-banner-clipped-then-fixed.jpg`; the frames are in `final/`. The tour's evolves and counters go through the
court's own entry points (`EvoCourt.evolve` / `countered`) via the dev seam, with a spent AI meter refilled by the rig first, and the
3D drawn at quarter resolution during the tour so a frame lands inside the 1 s banner. Organic evolves (AI at ELITE, the person's L3)
and organic counters (KNOCKED BACK on a strip) also landed in play.

## lane/hoops-anim, 2026-12-14 (the animation lane: bone pops, the stepping slide, p-layup2 "Fix those animations", the moving net; group "Anim · hoops")

**Knobs** (each 0 = the game as before):

| Knob | Default | What it does |
|---|---|---|
| `anim.layupGuideOn` | 1 (owner card v32 p-layup2) | The guide hand on the ball through the gather and the release, keyed into eight finishes (both sides; the reverse is left as it was, see below), with a gather key added and the guide arm baked onto the ball by IK (`poseClip.ts` `guide`). |
| `anim.finishGuideM` | 0.95 | animPolish's hand IK reach for the guide hand while a finish clip plays (it was 0.26 m for every clip). 0 = off. |
| `anim.popGuard` | **0 (ships off)** | The pop guard (`anim/hoopsAnimFix.ts`): the last pass on every hoops body's drawn pose. It eases the one-frame jumps. |
| `anim.popGuardHz` | 24 | How fast an eased jump catches up. |
| `hoops.movingNet` | 1 (desktop and TV; phones keep the make-only net unless 2) | The verlet net under the rim (`hoops/courtPhysical.ts`). It moves the court's own net vertices: no new mesh, no new draw. |
| `hoops.steppingDefenceOn` | 0 (unchanged) | Now finds the four authored `_v2` stepping slides (`bball_defend_slide_*_v2`). |

**Measured** (rig :3955, 1 min of bot play, seed 7, deterministic clock; the meter is `scripts/probes/hoops-anim/anim-ext.mjs`):

Pops a minute (the drawn pose):

| | Before (all lane knobs 0) | After (guard on, stepping slide on) |
|---|---|---|
| 1v1 hero | 245.6 | 104.5 |
| 1v1 defender | 137.7 | 45.2 |

This is the same seed in two runs; the game diverges after the first possession, so the clips played differ.

The pop guard on one stream (`scripts/probes/hoops-anim/replay.mts`, one dump replayed through the guard): 1v1 hero 244 → 100, defender
98 → 33. With the guard on, the drawn pose against the layers' pose in the same run (3v3): hero 60 → 31, mates 7 → 3 and 16 → 1, foes
34 → 15, 37 → 17 and 15 → 8.

The guard's price: the drawn bone sits off the game's pose by p90 3.8°, p99 42° (6% of bone-frames are over 10°). **≤ 2/min is not
reached.** The pops left are in the clips and the blends themselves: seams, crossfades into authored stops, and animPolish's 720 °/s
snap easing running into a stop. A causal last pass cannot remove them without trailing the pose far behind (uncapped: 60/min, but p99
79° off). It ships off for the owner's eye.

Defensive foot slide (lower foot, cm a frame, p50 / p90): 1v1 defender 1.99 / 9.99 before, 3.81 / 12.04 with the stepping slide.
**Not better in the game.**
- On the rig the clips hold the planted foot under 1.2 cm a frame at their stride (`hoopsAnim.rig.test.ts`).
- In play, the tree plays the lateral slide while 30–75% of the defender's travel is forward or back (only 76 of 402 slide frames
  were lateral), and above 3 m/s.
- The fix is in the tree's state choice (diagonal travel to its own clip, §6b #5–#6), not in these clips.
- `hoops.steppingDefenceOn` stays 0.

The moving net: on the 1v1 and 3v3 courts it finds the real net inside the hoop model `meshy_hoop_0_Mesh_0`: 18,297 vertices, in a
48,978-vertex span uploaded while the net moves. On the rig (phone tier, knob 2), no ball touched it in 30 s of play (0 uploads), so the
motion is checked by the unit tests only.

Guide palm to ball surface (cm; the `hoopsAnim.rig.test.ts` rig, gather / mid-way / release, before → after):

| Finish | Right hand ball | Left hand ball |
|---|---|---|
| layup | 48.3→0.4 / 83.4→-0.1 / 78→2.3 | 48→0.4 / 83.7→-0.1 / 78.5→3.3 |
| floater | 36.7→0.3 / 6.8→-0.5 / 59.3→3.4 | 36.2→0.3 / 5→-0.4 / 59.7→4.5 |
| finger roll | 38→0.3 / 33.9→-0.3 / 56.2→4.6 | 37.7→0 / 34.1→-0.3 / 56.5→5.6 |
| close hook layup | 14.9→-1 / 21.2→0.8 / 46.3→2.4 | 13.8→-1.1 / 20.9→0.8 / 47.3→3.5 |
| up and under | 44→1.4 / 30.2→0 / 60→5.2 | 43.5→1.6 / 28.8→0 / 61→6.4 |
| scoop | 42→1.1 / 48.2→1.4 / 57.2→4.8 | 41.7→1.3 / 48.3→1.9 / 57.2→5.7 |
| spin | 40.1→5.4 / 14.7→0.7 / 59.4→2.8 | 40.1→5.7 / 16.2→1.4 / 60→3.9 |
| double clutch | 53.1→5.2 / 31.1→-0.1 / 64.8→2.8 | 52.8→5.4 / 31.3→-0.1 / 65.3→3.9 |

Stepping slides on the rig at their stride: worst lower-foot travel 0.07 cm a frame (stance), 0 (sat-down).

**Flags.**
- Shared-file edits: `poseClip.ts` (the `guide` and `feetBody` options), `animPolish.ts` (the finish guide), `authored/basketball.ts`
  (the guided keys, the stepping slides), `authored/index.ts` and `clipRegistry.ts` (four clip names), and one hook line each in
  `OneVOneMode.ts` / `ThreeVThreeMode.ts`.
- Relaxed test: in `authored/basketball.test.ts`, two assertions that the off hand sits below the head at the release (the layup's
  mirror, the floater) now run on a build with `anim.layupGuideOn` 0. Owner card v32 p-layup2 asks for that hand to be ON the ball
  through the release, so with the knob on, the old assertion asserts the defect.
- New numbers (no tuned number changed):
  - the pop guard: GUARD_HZ 24, floor 420 °/s, K 3, window 6, hold 6 frames, peak 550 °/s, cap 45°;
  - the finish guide: FINISH_REACH_M 0.95, FINISH_STEP_M 0.06;
  - the guided layup keys: GUIDE_BALL_X_M 0.10, the gather key at 0.45 of the release;
  - the stepping slides: step 0.48 m, wide 0.72 / 0.80 m, lift 6 cm, stride 2.4 / 2.5 m/s.
- `assumption:` the pop meter's threshold (600 °/s, 3.5× the ±6-frame median, 3× the pace 3 frames away) is what reads as a pop. It
  was chosen from the drawn streams, not from the owner's eye.
- The reverse layup is not guided. Keyed onto the ball, its guide arm read as a wrong-way elbow on 3 / 4 frames (HOOPS MOTION 3c's
  test allows 2). It waits for a re-key.
- The pop guard's in-game `scene.metadata.popGuard` and the net's `scene.metadata.movingNet` are dev-only probe seams.

**Waiting for the art agent** (`docs/ART-BRIEF-ANIM-SHOTS.md` A1–A11, `docs/HOOPS-GAP-PLAN.md` §6b #5–#8):
- the runner, the face-up fadeaway left and right, the left-hand pull-up, the drift pull-up and the side-step jumper;
- the baseline layup, the other-foot gather, the power layup, the contested jumper with the mid-air adjust, the jump-stop dunk and the
  one-foot running dunk;
- the retreat run left and right, the re-keyed cross run and the hop step's foot contacts;
- a re-keyed reverse layup with the guide hand on the ball.

The stepping slides #1–#4 are now keyed here (authored, not captured); a capture can replace them by name.

## env-restore, 2026-12-14 (owner pick: "worlds come back to life"; group "World · life")

**What it is.** Each world has a **life level**, from 0 (drained) to 1 (alive). It is read from the save's story progress and never
written. Today's art is the alive end. A drained world:

- is greyer and leans cool: the grade loses saturation and gets a grey-blue tone; the sun, the sky light and the haze go toward a
  cool grey of the same brightness, so nothing gets darker;
- is emptier: it keeps a share of its birds, gulls, butterflies, motes, locals and watchers;
- is quieter: the ambient bed is lower, and the far games and cheers thin out;
- shows fewer signs of play: the Venice shootaround and the Sanctuary court's lines and rim are gone;
- has its lanterns at a quarter.

Each win brings back a share, and the change eases in over `world.lifeEaseSec`. Code: `lib/worldLife/` (`level.ts` pure, `mount.ts`
the writer, `worlds.ts` the per-world groups).

**What drives it** (read-only; a missing flag is today's look):

- **Stonerise (World 1):** while Chapter 1 is in progress, life = the Chapter 1 wins before the current beat ÷ 4. The four wins are
  b08-camp1, b09-mid, b11-camp2 and b13-boss.
  - `chapter.ch01.done`, or no chapter in progress, = 1.
  - The drain follows the camera across World 1 (`stoneriseWeight`), so the hub across the void stays alive.
- **Venice and the Sanctuary:** `docs/WORLD-LOCATIONS-SPEC.md` calls them core places, never drained, so they stay at 1. With
  `world.coreByStory` = 1 they follow Chapter 1 too, never below 0.35.
- **Other worlds:** the hooks are `lifeFromStory(worldId)` for a chapter's world, `lifeFromFlags([...])` for a place relit by flags,
  and `HubExtension.life(veniceSpec)` for a place grown round the hub. These are for the city's phase C7 (Lanternside's districts).

**How it writes.** At life 1 nothing is written. While a world is drained:

- The light rig's ColorCurves values are written as uniforms. The sun's and the sky's colours and the haze colour are written
  too, but never an intensity or a direction, so the phone's cached shadow map stays baked.
- Any other writer is respected: a value someone else wrote becomes the new base. Stonerise's art writes the light every frame,
  and the life level writes after it.
- Coming back to life hands every field back exactly, as are dispose and a weight of 0.
- People are only hidden or thinned, never added. A phone draws less, never more.
- With the phone's cached shadow map on, a flock the cache holds as static (a static buffer; `ShadowCache.movesByConstruction`) keeps
  its count and is only greyed. Measured before this rule: the cache judged the Sanctuary's flower heads and blossoms as moved once
  their count changed and drew them live from then on, 164 -> 166 phone draws, still 166 after the hand-back. With the rule:
  164 / 164 / 163 / 164 (life 1, 0.5, 0, back to 1).
- Never touched: the player, the partner, the residents, the Sanctuary play ball, care, quest logic, story text, paths and triggers.

**Knobs** (all new, group "World · life"):

| Knob | Ships | 0 = |
|---|---|---|
| `world.lifeOn` | **0** | every world as today (nothing mounted; `?world.life=0.3` previews a level on any world, and `?world.lifeOn=1` turns it on for a load) |
| `world.coreByStory` | 0 | Venice and the Sanctuary alive (the spec) |
| `world.drainSaturation` | 42 | no colour taken |
| `world.drainCool` | 0.6 | the light keeps its warmth |
| `world.drainPeople` | 0.25 | a drained world keeps none (1 = all) |
| `world.drainSound` | 0.55 | the drained bed silent (1 = as today) |
| `world.lifeEaseSec` | 3 | a change shows at once |

The per-world groups (`worlds.ts`, first-cut numbers, `[TUNE]`, none a tuned feel number):

- **Stonerise:** birds keep 0.2, the iron lanterns' glow, the glints' emission.
- **Venice:** gulls keep 0.34, watchers, locals, the shootaround off below 0.5 (desktop only; hoops and nets are merged into the
  court models), the lamps.
- **Sanctuary:** butterflies, birds keep 0.34, motes 0.2, blossoms 0.3, flowers 0.4, the court lines off below 0.3, the rim below
  0.25 (the pole and board stay), the lanterns.

Stonerise has no sign of play that can be taken away: its rims are merged into the iron mesh and its court lines live in the
paving's lightmap.

**Evidence** (lane scratch `env-restore/evidence/`):

- `*-strip.jpg`: life 0, 0.5 and 1 in the same frozen frame, desktop and phone, for Venice, the Sanctuary and Stonerise (the
  causeway and the court).
- `*-strips.json`: per level, the draws, active meshes, the difference against the life-1 control, and what was left on or off.
- `STORY-FLAGS.md`: which story progress drives each world.

**Frozen-frame numbers.** Each row is one load of the esbuild page, frozen, and rendered as: life 1 (control), 1 again (the noise
floor), 0.5, 0, and 1 again (the hand-back). The cells are WebGL draws / active meshes.

| World, tier | Life 1 | Life 0.5 | Life 0 | Back to 1 | Back to 1 vs control (share of pixels off by > 2) |
|---|---|---|---|---|---|
| Venice, desktop | 895 / 237 | 801 / 219 | 285 / 134 | 895 / 237 | 0.56 % (noise floor 0.76 %); nothing left on or off |
| Venice, phone | 58 / 38 | 58 / 38 | 58 / 38 | 58 / 38 | 1.66 % (noise floor 0.91 %: the sea); nothing left on or off |
| Sanctuary, desktop | 946 / 152 | 946 / 152 | 916 / 147 | 946 / 152 | 0.38 % (noise floor 0.47 %) |
| Sanctuary, phone | 164 / 97 | 164 / 97 | 163 / 96 | 164 / 97 | 0.64 % (noise floor 0.37 %) |
| Stonerise causeway, desktop | 261 / 65 | 261 / 65 | 261 / 65 | 261 / 65 | 0.62 % (noise floor 0.44 %) |
| Stonerise court, desktop | 215 / 43 | 215 / 43 | 215 / 43 | 215 / 43 | 0.29 % (noise floor 0.55 %) |
| Stonerise causeway, phone | 58 / 31 | 58 / 31 | 58 / 31 | 58 / 31 | 1.21 % (noise floor 0.53 %) |
| Stonerise court, phone | 52 / 26 | 52 / 26 | 52 / 26 | 52 / 26 | 1.11 % (noise floor 0.56 %) |

The hand-back's pixel share is at the noise floor or up to about 2× it. The meshes enabled and drawn are identical to the
control's; what moves between renders is the sea, the motes and the wings' shading, which keep a clock even when frozen.

**Phone rows** (`mobileBudget.json` is never written; `CHECK=1` only). One round each, with the worst frame per profile:

| Row | Budget | Today (upright / sideways) | Drained (upright / sideways) |
|---|---|---|---|
| `venice_hub` (`perf.sh`, `?world.life=0`) | 67 draws, 65 meshes, 88 MB | 54 / 62 draws; 31 / 42 meshes; 85 MB | 55 / 62 draws; 31 / 42 meshes; 85 MB |
| `adventure-story` (`w1-rig.mts` JOB=perf at b05-rail; drained = `world.lifeOn` 1 through the save's real progress) | 86 draws, 52 meshes, 80 particles, 48 MB | 66 / 69 draws; 39 meshes; 48 particles; 36 MB | 69 / 66 draws; 39 meshes; 48 particles; 36 MB |

Every row is inside its budget on both sides. The ±1–3 draws between sides are the played sweep's run-to-run noise: the worst frame
lands on different frames. The frozen frames above show no draw added at any level.

**The story path, end to end.** `world.lifeOn` 1 alone, with no `?world.life`, at Chapter 1's b05-rail (no win yet): the page logs
`[FEL-LIFE] stonerise: mounted, target 0.00`, and the drain is live before any probe forces a level. For example, the glints'
emission is cut, so the frame shows 17 live particles against 67 today.

## movement-depth: the running arms (owner 2026-12-16: "the arms look bent")

| Knob | Default | Was | What it does |
|---|---|---|---|
| `hoops.offArmRun` | 1 | (new) | The dribbler's free arm swings from its own shoulder at a run. 0 = the fixed spot beside the hip. |
| `anim.captureElbowOpen` | 78° | (new) | The least an elbow opens to in the recorded runs and the backpedal. 0 = as recorded. Read when a body loads. |

Measured on the hero (`lib/babylon/anim/runArms.test.ts`; the elbow's inside angle, 180 = straight): the dribbler's free elbow at full
speed was 27–55°, and the recorded run's 34–81°.

## movement-depth: moving at more than one speed (owner 2026-12-17)

One new knob: `arena.surroundV1`, default 1. Textured palms and market tents between the arena's walls and its horizon, in every
arena sport. 0 = empty ground, the look before.

The rest are constants beside the code, not knobs. No running speed, jump height or score changed in any of them.

| Where | Number | What it does |
|---|---|---|
| `anim/runGears.ts` | walk from 0.3, jog 2.5, run 4.7, sprint 7.2 m/s; left 12 % lower | Which stride the open world, Free Run and arena soccer play |
| `anim/runGears.ts` | 1.75 / 3.7 / 5.8 / 8.6 m/s | The ground each stride covers at its normal pace (the walk's was 1.6) |
| `adventure/movement/look.ts` | rising 4.5, falling -5, dropping -17 m/s | Which jump pose plays |
| `adventure/movement/look.ts` | soft landing 0.17 s; heavy from 17 m/s, 0.45 s | The knees on landing, drawn only |
| `modes/KarateEndlessMode.ts` | `WALL_JUMP_SEC` 0.72 | The wall jump keeps the wall flip's safe time |
| `arena/arenaGait.ts` | sideways past 45 degrees, backward past 135 | When an arena defender slides or backpedals |
| `arena/arenaGait.ts` | `ARENA_HOLD` 0.14 | How far under an edge a stride is kept, so it does not flicker |

`assumption:` arena soccer's dribble covers 3.6 m/s at its normal pace (not measured).

## The venue pass (2026-12-17)

| Knob | Default | What it does |
|---|---|---|
| `venue.kitSurfaceV1` | 1 | Bark, leaf, rock, canvas, steel, brick and concrete on the flat-coloured kit models; trees and bushes differ by up to 16 % in size and 14 % in light; the forest courts' trees get lumpy crowns, roots and limbs. 0 = the flat look |
| `venue.structuresV1` | 1 | The built scenery in `visual/venueStructures.ts`: tanks, lanterns, scoreboards, lift towers and so on. 0 = none. A phone leaves out the pieces marked `far` |

The Beach Bowl and the Beach Pitch have their own prop sets now. They wore the volleyball court's, which stood palms, tents and a fence in the field.

## The gameplay pass (2026-12-17)

| Knob | Default | What it does |
|---|---|---|
| `arena.moveWeightV1` | 1 | Weight in the Physics Arena's feet, in all four arena games. 0 = the feet before |
| `combat.fightWeightV1` | 1 | Karate Versus, Mixed Combat and The Hundred: the walk starts and stops over a few frames. In the two versus modes both fighters also back off and side-step slower than they close. 0 = as before |

The numbers beside the code. No top speed forward and no jump height changed.

| Where | Number | Before |
|---|---|---|
| `arena/arenaMove.ts` `MOVE` | push 30 m/s² from rest; at a full sprint 14 to build, 22 to turn, 20 to stop (soccer: the same shares of 28) | 30 (soccer 28) at every speed |
| `arena/arenaMove.ts` `LANDING` | half the push for 0.14 s after a jump (hoops) | none |
| `arena/arenaMove.ts` `DIRECTION` | 94 % sideways, 86 % backward (hoops, without the ball) | 100 % |
| `arena/arenaMove.ts` `LINE_BRAKE` | slows into the court line at 16 m/s² | thrown back at 1.5 m/s |
| `arena/arenaMove.ts` `PRESS_KEEP_SEC` | a jump pressed up to 0.16 s before landing counts | lost |
| `arena/arenaMove.ts` `DUNK_RUN` | the take-off bends the run by up to 3.2 m/s so the hand meets the ring | kept the run he had |
| `modes/PhysicsArena3v3Mode.ts` `CATCH_SHOT_SEC` | shoot held while a pass is coming (up to 1.2 s) is a catch and shoot | lost |
| `core/fightFootwork.ts` `FIGHT_STEP` | 92 % sideways, 82 % backward, both fighters | 100 % |
| `core/fighterRamp.ts` (not changed) | 90 % of full speed in 0.13 s, stopped in 0.08 s | only the player in Mixed Combat had it |

Always on, whatever the knobs say: in arena 1v1 soccer a ball stuck in one place for 4 s is dropped back in, as the 3v3 already did.
**hoops-powers, addendum (2026-12-15): the booth.** The evolutions and the rule card are wired to lane/hoops-sound's typed hook
(`mic.pbp`): `EvoCourt.pbpOf` sends my meter full (`evo.ready`, us), my evolution and theirs (`evo.on`), a counter told from the side
that played it (`evo.counter`), a knock-back from the side that lost the form (`evo.knocked`), and my evolution's end (`evo.end`).
A team-mate's own moment is left to the banner, because the booth's lines say "you" and "they". Each mode reads the rule card once a
game (`rule.card`), on the first frame the mic is up. evoCourt.test "the booth hook" pins the mapping.

## env-scale, 2026-12-15 (queued environment lanes item 3, owner pick 2026-12-07: "a real horizon (skyline, hills, distant islands as impostors/cards); GPU-instanced dense foliage and grass; ground decals (cracks, leaves, puddles); scenery LODs; occlusion culling"; group "Art · scale")

Five knobs, cross-world (Venice hub, Stonerise / World 1 in the story, the Sanctuary; **never the city**: its phone row has no draw
to spare, 76 of 76). Each knob is 0 = today (nothing built, nothing loaded), 1 = desktop and TV, 2 = phones too (the art-courts rule).
The light rig mounts the parts with one line (`scene/LightRig.ts`, after the bake), through `scene/envScaleMount.ts`. That file loads
`scene/envScale.ts` on demand, and only when a knob reaches the tier in one of the three worlds. `scene/envScaleKnobs.ts` holds the
switches and imports nothing but `feel()`. `scene/envScalePlan.ts` is the pure plan: the placements, the horizon's shape and the LOD
numbers. It is unit-tested (`envScalePlan.test.ts`).

| Knob | Ships | What it does | Why that value |
|---|---|---|---|
| `art.envHorizon` | **1** | One ring of far silhouettes round the camera, drawn like the sky. Venice: coast hills, an inland range, a low city skyline, a headland and an island, with the west open to the sea. World 1: far peaks and stone islands over the cloud sea. The Sanctuary: blue ridges. The colour is per vertex, with the scene's fog colour as haze. Each frame the ring is set just inside the sky dome in every direction, because a dome writes depth and would hide it. 1 draw, no texture, casts no shadow. | Clearly better on the frozen frames in Venice and World 1: the sand behind the courts and the beach no longer meet an empty pink sky, and World 1's tops no longer end in a blank fog wall. The Sanctuary shows no change at its spots, because its own hills stand in front of the ring at 576–600 m. That costs 1 desktop draw. |
| `art.envFoliage` | **1** | Grass tufts as GPU thin instances: one draw for every tuft in a world, and no shadow cast (receive only). A desktop tuft is 6 blades × 3 segments (30 triangles); a phone tuft is 4 × 2. Far tufts thin out in the vertex shader (all kept to 26 m and gone past 60 m on desktop; 16 / 34 m on phones), and the blades sway. Placement follows each world's own rules: World 1's tops at ground level, off the paving, clear of everything `blockedBy` refuses; Venice's dune grass at the back of the beach and weeds at the foot of the courts' fences, never inside a fence; the Sanctuary's lawn wherever the garden's `busy()` says no (not the hills outside the fence: tufts there read as dark specks floating over the slopes, so that ring was dropped). | Clearly better on desktop in all three worlds: the bare moss tops of World 1, the lawn and hills of the Sanctuary, and the Venice dunes. On a phone the fewer tufts read as stray weeds, which is not clearly better, so phones stay as today. |
| `art.envDecals` | 0 | Hairline cracks on the paving and concrete, fallen leaves under trees and along edges, and puddles where water would stand (glossy PBR on desktop; dark wet patches on a phone). Shapes only: no letters, no graffiti, no brands. Never on a court. | Not clearly better. At play distance the cracks and leaves are barely there (a few faint dashes and flecks). On the phone frames World 1's wet patches read as dark holes floating on the path. The first build's cracks read as black snakes, so the shipped geometry is hairline (6–9 mm, tapering to 2 mm) and lighter. |
| `art.envLod` | 0 | The engine's `addLODLevel(d, null)` on small still scenery (radius ≤ 3 m). `d` is where the prop would cover 1.5 px, or where the fog hides it, whichever is nearer. | No gain. Venice has 6 such props, the nearest drop at 330–361 m, beyond its 280 m dome. World 1 has none that qualify (no plain, still mesh of that size in its scenery). The Sanctuary has 62, the nearest drop at 252 m. The Kenney kit models are 30–200 triangles, so a simplified LOD would save nothing either. |
| `art.envOcclusion` | 0 | Optimistic, conservative occlusion queries on big still scenery (radius 2.5–60 m). | Does not pay. Each query is a small draw of its own. Hidden per frame: Venice 0–2 of 10 queried meshes, World 1 0 of 2, the Sanctuary 4 of 29. |

**Measured on the rig** (`scripts/probes/env-scale/rig.mts`: the env-bake static pages; render loop frozen; the same frame drawn with the
parts on, off and on again through the dev hook `window.__FEL_ENV_SCALE__`; desktop 1024×576, phone 390×844 DPR 3). The on→on2 noise
is the player's idle animation: 0.2–1.5 % of pixels moved by more than 8 levels (env-bake's was 1.2 %). Off→on with every part on:

| | Spots | Pixels changed, off → on |
|---|---|---|
| Venice desktop | gate, run, pier | 4.2 %, 1.7 %, 12.0 % |
| Venice phone | gate, run, pier | 3.5 %, 0.6 %, 3.1 % |
| World 1 desktop | causeway, field, arena, edge | 11.1 %, 13.2 %, 2.3 %, 3.1 % |
| World 1 phone | causeway, field, arena, edge | 2.9 %, 0.9 %, 0.5 %, 3.9 % |
| Sanctuary desktop | gate, plaza | 14.3 %, 9.2 % |

What each part adds when it is on: active meshes +3 on a phone (horizon, grass, marks) and +4 on desktop (plus the glossy puddles).
No texture, so no row's texture MB moves. CPU to place everything (node, first call): World 1 desktop 121 ms, the Sanctuary at most 62 ms (measured with the
hill ring), Venice 8 ms; on phones 57 / 18 / 1 ms. Paid once on load, in the lazy chunk.

**The phone rows, before → after (as shipped): unchanged, by construction.** Every knob ships at most 1, and at 1
`envPartsWanted(mode, 'mobile')` is empty, so `envScaleMount.ts` never loads `envScale.ts` on a phone and builds nothing. The unit test
"as shipped" pins that for all three worlds. So `venice_hub` (67 / 65 / 88 MB) stays at env-bake's 54 / 62 draws (upright / sideways)
and 87 MB, and `adventure-story` (86 / 52 / 48 MB) stays at 66 / 66 draws and 37 MB. No texture is added at any setting. The MB are env-bake's, read in the old 4 B/px unit; phone-ktx2's GPU unit changes
nothing here, because env-scale adds no texture in either unit.
What 2 (phones too) would cost, from the rig's own counters (active meshes, every part forced on, not by the rows' sweep): +3 meshes
on a phone in Venice (37 → 40) and World 1 (31 → 34). These are the horizon, the grass and the marks; none casts a shadow, so +3 draws,
or +2 without the decals. On env-bake's numbers that is Venice sideways 62 → 65 of 67 and World 1 66 → 69 of 86. It would fit, but it
is not measured by the sweep: measure it before switching phones on.

Evidence (left = today, right = on; the same frozen frame, desktop 1024×576 unless named phone):
- as shipped (horizon 1, grass 1): `<scratch>/env-scale/evidence/shipped/<world>-desktop-<spot>-today-vs-shipped.jpg`, for Venice
  gate / run / pier, World 1 field / causeway, and the Sanctuary gate / plaza / shelter. The Venice frames predate the grass's light
  floor.
- every part on (2, decals, LOD and occlusion included), the frames behind the "not clearly better" calls:
  `<scratch>/env-scale/evidence/all-parts-2/<world>-<desktop|phone>-<spot>-off-vs-all-on.jpg`.

Flags (reversible; the owner's eye is the judge):
- New look numbers, all `assumption:` and none tuned before: the tuft counts (Venice 2400 / 900, World 1 9000 / 3200, Sanctuary 4200 /
  1440 on the lawn only, desktop / phone), the grass keep and drop distances, the palettes (Venice pale olive and straw, World 1 moss green, the Sanctuary
  fresh green), the grass's light floor (emissive 0.22 times its own colour; the plain material gets no image light, so shaded tufts
  went near black against the PBR ground), and the horizon's layers, heights and arcs (`HORIZON` in `envScalePlan.ts`).
- `assumption:` north is −z (`lib/adventure/venice/layout.ts` says so). In Venice the sea is west, so the horizon leaves the west open
  except for an island arc.
- Venice's copies of the courts' fence half-sizes and of the midground islands are pinned to their sources by a test.
- No walk, collider, trigger, camera or tuned feel number moved. No `mobileBudget.json` change.
- Cross-lane, env-weather (fixed here at the coordinator's request, after that lane closed): its wet-ground scan
  (`lib/envWeather/mount.ts` `isGround`) reads a low, wide bounding box as ground, and the grass mesh `grass_envs` has that shape. So
  in rain the grass would have taken the wet look and the puddles. `grass_envs` is now in that file's `NOT_WET_RE`, pinned by a test in
  `mount.test.ts`. The horizon follows the weather's haze by itself (it reads the fog colour every frame).

## phone-ktx2, 2026-12-15 (owner card v32: p-ktx2count "count KTX2 at its real size", p-tex48 "keep 48"; knob `art.phoneKtx2`, group "Render · edges")

**1. The phone rows count a compressed map at its real size.** `mobileBudget.json` gains `"textureUnit": "gpu"` and a note: a row's
`textureMb` is the GPU's real texture memory, the count the in-game PerfMonitor already keeps — a KTX2 map at its block format's rate
(ETC2 RGB 0.5 B/px, ETC2 RGBA / ASTC 4×4 / BC7 1 B/px), every other texture 4 B/px, ×1.33 with mips, render targets not counted.
Until now the rows' sweep (`scripts/probes/_perf-sweep.mts`) wrote its RGBA count (every map 4 B/px). What changed:
- `_perf-sweep.mts` writes `texGpuMb` into a row (it already read both); `adv-phone/phone-rig.mts` (the story row's whole-world sweep)
  counts the same way. `scripts/mobile-budget-tests.ts` fails if the table drops the unit or the probe goes back to the RGBA count.
- `scripts/hoops-phone-budget-tests.ts` (the static per-mode ledger) prices a KTX2 file from its own header at a phone's upload rate
  (`lib/babylon/core/textureBytes.ts` `ktx2PhoneBytes`: Babylon's decoder on a WebGL2 phone takes ETC2 for ETC1S — RGB 0.5 B/px, RGBA
  1 B/px — and ASTC 4×4 for UASTC, 1 B/px; a test pins that to the vendored decoder), never under the phone texture cap (it only caps
  canvas-decoded maps), and checks the kit body by the shipped rule (`bodyUrlForTier`) and both phone files mode by mode.
- `lib/nexus-studio/budget.ts` (the Studio's phone meter) counts in the same unit.
- **No budget and no measured number moved.** A frame with no compressed map reads the same in both units, and every row was measured
  so (1v1 as shipped: 133 MB RGBA = 133 MB GPU). adventure-story's 36 MB was read in the old unit while World 1 loads KTX2 maps, so it
  is an upper bound; its budget stays 48 (p-tex48).

**The rows, knob 0 (today) → knob 1 (the KTX2 kit body), the rows' own method** (zone page, `scripts/probes/phase1-close/run.sh`
sweep: SwiftShader, 390×844 DPR 3, RASTER 4, SEED 7, 6 game s, `?perf=off`; one run each):

| Row (budget draws / meshes / MB) | Orientation | Draws | Active meshes | Texture MB, RGBA count / GPU count |
|---|---|---|---|---|
| `onevone` (126 / 69 / 156), knob 0 → knob 1 (shipped ETC1S file) | upright | 86 → 86 | 45 → 45 | 133 / 133 → 161 / 126 |
| | sideways | 96 → 97 | 52 → 53 | 133 / 133 → 161 / 126 |
| `onevone`, knob 1 with the UASTC-face file (candidate) | upright / sideways | 86 / 97 | 45 / 53 | 161 / 127 |
| `venice_hub` (67 / 65 / 88), knob 0 (the unit change only) | upright | 54 | 31 | 87 / 86 (env-bake's KTX2 light map) |
| | sideways | 62 | 42 | 87 / 86 |

The old count would have put knob 1 at 161 MB, over 1v1's 156; the real count is 126, inside. Venice's row was 1 MB under its 88 on
the old count; it reads 86 on the real one (not re-written: the row's measured number stays as it was, the same frame).
The other three hoops rows by the static ledger (the bodies they load × their real rates; knob 0 → knob 1, same draws and meshes):
threevthree 167 → 162 MB of 174, threepoint 159 → 153 of 173, onevone 131 → 125 of 156, dunk 201 → 196 of 220. The kit body's own
maps: halved file 17.6 MB, KTX2 file 12.4 MB at its real rate (61.5 MB if it were counted at 4 B/px — the old count's 161).

**2. A higher-quality encode for the kit's skin and face maps.** `scripts/art/lod-build.mts --phone-ktx2 --face=<enc>` (`uastc`,
`uastc-rdo:<q>`, `etc1s:<q>[:<level>]`, or `none` = today's ETC1S, byte-identical to the shipped files — checked with `cmp`) re-encodes
only the colour maps of the skin and eye materials (`faceMapOf`); every other map and the LOD chain are unchanged. Measured offline
(`scripts/probes/phone-ktx2/map-quality.mts`: Babylon's own decoder in Node, the head's UV triangles as the mask; PSNR to the full map,
"detail" = the high-frequency energy kept):

| Male face | today's halved 1024 webp | ETC1S q128 (shipped) | ETC1S q255 | UASTC RDO 1 | UASTC |
|---|---|---|---|---|---|
| PSNR / detail | 34.4 dB / 0.56 | 36.9 / 0.84 | 38.9 / 0.93 | 49.0 / 1.02 | 54.2 / 1.00 |
| male file | 2.1 MB (halved) | 3146 KB | 3242 KB | 5072 KB | 5507 KB |
| female file | 2.2 MB | 3237 KB | 3354 KB | 5576 KB | 6189 KB |

(Female face: 32.6 / 35.1 / 37.5 / 48.0 / 51.5 dB. Eyes: 41.3 / 41.7 / 50.4 / 55.0 dB for the four encodes.)

**3. The knob stays 0 — not clearly sharper on the phone.** The frozen-frame close-up (`scripts/probes/phone-ktx2/closeup.mjs`: one
held pose, the same frame rendered with each file, phone 390×844 DPR 3 upright and sideways, face and shoulders crops; a control render
of the same file twice reads 55–61 dB, so differences under ~55 dB are real and above it noise) reads the phone face against desktop:
today 48.4 dB, knob 1 with the shipped file 48.0, with the UASTC face maps 47.6; sideways 51.7 / 52.1 / 51.1; the detail energy the same
(0.40 upright, 1.61 sideways) in every variant. Why: **on the phone the player's face is not drawn from the kit file's skin map.** The
skin material's albedo is the skin library's `/models/skins/<skin>-1024.jpg`, put on at runtime (`playerIdentity` `skinMapUrl`, the
mobile tier's 1024 map), and the eyes are a 256 px procedural map; the kit file's skin and eye maps are replaced before the first frame.
Only the hair, shoes and other kit maps come from the KTX2 file, and those are not what reads as the face. So `art.phoneKtx2` stays 0
and the shipped phone files keep their ETC1S face maps (`PHONE_KTX2_FACE = 'none'`); the encode switch is there for when they matter.

What would sharpen the phone face (measured, not shipped — another file's call): the skin library's 2048 map on phones. Swapped in
the same frame, the face reads 51.5 dB as the JPEG (sideways 60.5), 49.6 as a UASTC KTX2 (2328 KB on disk; 5.3 MB on the GPU, the same
as today's 1024 JPEG at 4 B/px), 48.3 as ETC1S q255 (469 KB). `scripts/probes/phone-ktx2/skin-ktx2.mts` encodes those.

Evidence (`<scratch>` = `/tmp/claude-0/s/588657014458/scratchpad/phone-ktx2/evidence`): `closeup-{phone,sideways}-{face,shoulders}-today-vs-ktx2.jpg`
(today | knob 1 shipped | knob 1 UASTC face | desktop), `closeup-…-skin-library.jpg` (the 2048 skin map variants), `map-{male,female}-{face,eyes}.jpg`
and `map-quality-{male,female}.json`, `closeup.json`.

Flags: the rows' texture unit changed (the owner's pick; no number moved); the Studio phone meter now reads the GPU count; the story
row's sweep reads the GPU count; `assumption:` a WebGL2 phone gets ETC2 for ETC1S and ASTC for UASTC (Babylon's decoder order; an iPhone
or Android GPU without ASTC gets ETC2 for UASTC too, the same 1 B/px); `assumption:` one sweep run per side is enough for a knob that
stays 0 (the rows themselves are not re-written). No tuned feel number, no budget, no shipped asset changed.

## city-c2, 2026-12-15 (WORLD-LOCATIONS-SPEC phase C2 "the doors"; owner card 2026-12-08 "the city — Lanternside, and how it opens"; group "City · doors")

**What you can do now** (still on the unlisted `/play/city`):
- **The hoops doors first** (owner pick 6). Walk up to a gold ring and the card opens the door's own pages, one tap each, told
  they came from the city (`?from=city&spot=<door>`, the page's own query kept): the end screen and the game's Leave come back
  beside the door, facing it.
  - **The Commons Courts** (the Commons): two full courts under four light poles and a bleacher — Threes, Ones.
  - **Blossom Park** (the Commons): a court under pink cherries — Ones, Threes, the Dunk, each at the shipped Blossom location.
  - **The Lantern Gym** (Floodlight Hill): the old brick gym — Threes, Ones, Beach Rally (`?place=gym`), Build your player. Its
    card's `unlock` is Chapter 2; drained only through env-restore's life level (below), and it still opens every game (pick 3).
  - **The Physics Arena** (Floodlight Hill): the glass hall's door opens `/play/arena` while the arena's own switch (`arena.on`)
    is on; off, the card says "Closed for now." The arena itself is untouched (frozen).
- **The real services next: the Garden Gate** (Stormside): a hedged garden with a closed gate and an old tree; the card opens the
  Sanctuary; the Sanctuary's corner link goes back to the city beside the gate (the Play link unchanged otherwise).
- **Dark arches** for every place of the spec not built yet (78, each in its own district, in front of a building where one
  stands, freestanding otherwise), plus the gate ring's two dark arches: the card names the place, says it is not built yet, and
  "Open the menu" opens the map on its Modes list — every mode one tap away (the city is never a step in front of a game).
- **The ways back**: the Stonerise gate and Venice's Lamplit Gate open the story with `?from=city&spot=`; the story's way out is
  "Back to the city" beside that gate. The boat from Venice's pier in the city comes back to the city at the pier.
- **The party seat** (pick 5, your party only): on a court with an online seat (Venice's two courts, the Commons Courts, the
  Lantern Gym), the party's host with a friend connected gets "Play with your party": the start offer goes out as from the
  party bar, with the host's activity line naming the court ("In Lanternside · The Commons Courts"); every member's countdown
  adds the city's way back. No strangers: nothing here matches anyone outside the party.
- **The City chip on Play** (pick 4), behind `city.playChip`: "Lanternside", beside Venice, the Arena and the Sanctuary.

**How it is built.** Data in `lib/adventure/city/`: `cityPlaces.ts` (the 93 city places of `docs/world-locations.json`, held in
step by a test), `cityDoors.ts` (the doors, their lots, their rings), `cityArches.ts` (the dark arches), `cityLinks.ts` (the
lean ways back: no import, read by the party bar on every page and the Sanctuary's first paint), `cityLife.ts` (drained or not).
Every door and arch is vertex colour in the ONE far mesh and the near facade ring (no draw added by construction:
`scripts/city-budget-tests.ts` holds the view at five meshes and the far mesh's growth under 4,500 triangles); the gold rings are
instances of Venice's ring master. No new database table, no new file loaded, no food buff, no ad, no promo.

**Knobs** (all new, group "City · doors"; the spec's `city.doors.hoops` is not a valid knob id — one dot — so `city.doorsHoops`):

| Knob | Ships | 0 = |
|---|---|---|
| `city.doorsHoops` | 1 | no hoops door (Commons Courts, Blossom Park, Lantern Gym, Physics Arena door): the C1 pieces |
| `city.doorsStory` | 1 | no Garden Gate: the C1 piece |
| `city.darkArches` | 1 | no dark arch (the gate ring's two arches stay unlit and open nothing, as in C1) |
| `city.returnExits` | 1 | the story's gates and the boat come back to Venice or Play as in C1; the Sanctuary's corner says Play; the end screen keeps only its B-button way back |
| `city.partySeat` | 1 | no "Play with your party" on the city's courts |
| `city.playChip` | **1** (measured, below) | no Lanternside chip on Play: the city unlisted again |

Drained is not a new switch: it is env-restore's `world.lifeOn` (shipped 0, the owner's open call). On, with a story started and
Chapter 2 not done, the Lantern Gym is drawn with boarded windows and its card says so; off, it is the brick gym as built. Core
places are never drained (owner 2026-12-15).

**Phone numbers** (the mobileBudget profile through the esbuild page, `scripts/probes/city-shell/perf.sh` on :3965: 390 × 844
upright and 844 × 390 sideways, DPR 3, mobile tier, 4× CPU, SwiftShader, SEED 7, 6 game seconds, worst frame), all with
`render.phoneSharpen` on (0.15, its shipped value). Before = the same page with C2's three content switches at 0 (C1's city).

| Where | Before: upright · sideways draws / meshes | C2 shipped: upright · sideways | Texture MB | Bodies · particles |
|---|---|---|---|---|
| Venice today (`venice_hub`, the control) | — | 54 / 31 · 62 / 42 | 86.7 | 1 · 0 |
| The city at Venice (`at=venice`) | — | 54 / 31 · 62 / 42 (= Venice's frame) | 85.2 | 1 · 0 |
| The square (Crossroads, dark arches round it) | 38 / 15 · 42 / 19 | 38 / 15 · **43 / 20** | 87.8 | 1 · 0 |
| Soundcheck Row (C1's worst place) | 40 / 17 · 43 / 19 | 40 / 17 · 43 / 19 | 87.8 | 1 · 0 |
| Beside the Commons Courts | 39 / 16 · 40 / 17 | 39 / 16 · 40 / **19** | 87.8 | 1 · 0 |
| Beside the Lantern Gym (and the arena hall) | 38 / 15 · 38 / 15 | 38 / 15 · 38 / 15 | 87.8 | 1 · 0 |
| Beside the Garden Gate | — | 39 / 17 · 40 / 20 | 87.8 | 1 · 0 |
| Beside Blossom Park | — | 39 / 16 · 40 / 18 | 87.8 | 1 · 0 |
| Hearth Market | — | 38 / 15 · 39 / 16 | 87.8 | 1 · 0 |
| Floodlight Hill | — | 38 / 15 · 39 / 16 | 87.8 | 1 · 0 |

Row `city` (budget 76 draws, 56 active meshes, 88 MB, 2 bodies, 0 particles): worst **62 / 42**, 87.8 MB, 1 body, 0 particles —
inside, both ways, with the sharpen pass on. Row `venice_hub` (67 / 65): 62 / 42, inside. No budget raised; `mobileBudget.json`
untouched (its `measured` block still says C1's 76 / 56: left for the owner, since lane phone-ktx2 holds that file's profile line).
The +1 draw sideways at the square and the +2 meshes beside the Commons Courts are the gold rings (instances of Venice's ring
master) coming into the frame; the doors and arches themselves are vertex colour in the far mesh and the facade ring (+3,692
triangles on the far mesh, guarded at 4,500 by `scripts/city-budget-tests.ts`).
**Finding:** C1's worst frame (Soundcheck Row sideways, 76 / 56, "Venice 306 m off: still drawn") now reads 43 / 19 on the same
rig with C2 off too: the drop came in with lane/finish-release after city-shell, not with C2. **Flag:** frame time on this rig is
box noise (work p50 17–26 ms across the places at 4× CPU); a real-phone walk is still the judge of feel.

**The chip** (`city.playChip` 1): the owner's condition was "only after /play/city is measured on a phone and inside its budget
row". `assumption:` the mobileBudget phone profile above (every row in this repo is measured this way) counts as "measured on a
phone". If the owner meant a real handset, set `city.playChip` to 0 — the chip goes, nothing else changes.

**Flags and assumptions.**
- `assumption:` every place name and card line comes from `docs/world-locations.json` / the spec's cards; `[PLACEHOLDER]` names
  show without the tag on the card.
- `assumption:` the Physics Arena door is grouped under `city.doorsHoops` (its card is a hoops-first door) and opens only while
  `arena.on` is on; the arena page itself is untouched (frozen), so its way back is the browser's Back (the city reads `?spot=`).
- `assumption:` "Build your player" (`/creator/hoops`) is not a game page: no city mark, its way back is the browser's Back.
- `assumption:` `/play/venice` keeps working as its own page and is never redirected into the city.
- `assumption:` the dark arches are not solid (a frame on a wall or freestanding), so they never block a street; a freestanding one
  stands on its lot, clear of the props.
- `assumption:` the gate ring's side arch stays dark (its card waits on a later chapter), like the Lantern arch.
- Flag (a test changed, not relaxed): `scripts/city-budget-tests.ts`'s far/landmark regex now accepts `farGeometry(doors)`; it still
  asserts one mesh each, and adds three checks.
- No tuned feel number changed. No new database table, no schema, no Prisma, no dependency, no deploy file, no price, no legal text.
## env-weather, 2026-12-15 (owner queue 2026-12-07, item 4: time of day and weather per world, wet ground, rain inside the phone rows, the places' sound beds; group "Env · weather")

Venice, World 1 (Stonerise) and the Sanctuary can now be drawn at another hour and in other weather, the ground soaks in rain, the
rain is drawn without particles, and each place has its own sound bed under the world's bed. Code: `lib/envWeather/` (`plan.ts` the
numbers, `mount.ts` the hook, `rain.ts` the rain sheet, `beds.ts` the sound). Each mode makes two commented calls: `mountEnvWeather`
once in its load, and `envWeatherFrame` every frame after its own art and before env-restore's life update. With every knob at its
shipped value nothing is mounted, so the game is exactly as before (`mount.test.ts` checks all three modes).

**Knobs** (0 = today):

| Knob | Shipped | What it does |
| `env.weatherWorld1` / `env.weatherVenice` / `env.weatherSanctuary` | **0** (clear, as before) | 1 overcast, 2 rain, 3 storm, 4 changing on the clock. Changing runs a 12-minute cycle: clear 5 min, overcast 2, rain 3, overcast 2, with 40 s turns. Each world is offset, so they are not in step. |
| `env.timeOfDay` | **0** (each world at its own hour) | 1 morning, 2 golden hour, 3 dusk. |
| `env.rainFx` | **1** (desktop and TV) | Draws the rain sheet. It only acts when a world rains, and every weather ships 0. Setting 2 adds phones, which is one draw over the Venice hub row sideways (see below). |
| `env.wetGround` | 2 (phones too, without puddles) | Soaks the ground (darker, glossier). Desktop and TV also get puddles. Only acts when a world rains. |
| `env.ambientBeds` | **0** | Each place's sound bed: Venice has waves and gulls on the beach, a distant crowd at the courts and boardwalk; Stonerise has wind on the causeway and heights and a far crowd at the arena; the Sanctuary has birdsong in the garden, a brook at the pond and wind on the hills. |
| `env.storyStorm` | **0** | After Chapter 1 is done, a storm gathers over the Stormside Courts gate (hub gate w2). It is a look and sound only. The save is read, never written. Chapter 1's last line is "A storm is gathering there". |

**How it stays out of env-bake's and env-restore's way**

- **The bake.** The sun never moves. env-bake's maps are sky occlusion, the same at every hour, and the phone's cached shadow map
  stays valid. The hour and the clouds are a tint over the bake:
  - sun and hemisphere intensities;
  - `scene.environmentIntensity`, which dims the image-based light and the probes;
  - the grade's global hue, density and exposure, and midtone saturation;
  - fog density;
  - the sky dome. For Venice's photographed dome, the `FELSky` plugin's cloud cover, sun glow and cloud colours change. For painted
    domes, the colour is greyed and dimmed.
  The baked pictures themselves are never swapped.
- **env-restore.** Each lane writes its own fields:
  - env-restore writes the light colours, fog colour, saturation, highlight and shadow grade, glows and the bed level.
  - This lane writes the fields listed above. Every write is an own-or-adopt slot, so a per-frame writer is never compounded
    (Stonerise's art writes the light every frame).
  - The beds build on `lib/worldLife`. The living layers (birds, gulls, crowd) follow its `soundGain()`. The place's own layers
    (wind, waves, brook) follow `bedGain(drawn, world.drainSound)`, the gain it gives the world's bed. Rain and thunder are weather,
    so the life level never scales them.
- **Settings and the kids rule.**
  - Everything plays into SoundKit's SFX bus, so the SFX level, voice ducking and preset all apply.
  - Nothing plays while muted, or while the world's own bed is silent (the ambience setting is off).
  - Thunder is far and soft: a slow swell and a low rumble, with no flash and no bang.
  - Original procedural audio made from noise and the game's own nature cues, credited in `lib/credits/credits.ts`.

**Measured**

Pictures: `scripts/probes/env-weather/rig.mts` (JOB=shots). The same frozen frame is drawn with the weather off and with each variant.
Each world is checked at env-bake's three spots, with a control (the OFF frame twice) and off → off2 (switched back off).

| World (desktop) | control (mean / px changed) | off → off2 | overcast | rain | storm | golden | dusk |
|---|---|---|---|---|---|---|---|
| Venice gate | 0.08 / 0.25 % | 0.26 / 0.6 % | 18.5 | 28.4 | 52.1 | 9.3 | 44.0 |
| Venice run | 0.18 / 0.4 % | 0.88 / 1.3 % | 19.7 | 26.2 | 50.9 | 9.8 | 44.9 |
| Venice pier | 0.22 / 0.5 % | 0.05 / 0.2 % | 26.5 | 39.3 | 69.2 | 15.4 | 60.5 |
| Stonerise causeway | 0.17 / 0.4 % | 0.22 / 0.5 % | 26.5 | 33.0 | 54.7 | 9.3 | 52.6 |
| Stonerise field | 0.18 / 0.4 % | 0.11 / 0.3 % | 23.4 | 29.2 | 48.3 | 9.0 | 47.5 |
| Sanctuary gate | 0.15 / 0.4 % | 0.13 / 0.3 % | 14.1 | 22.0 | 40.1 | 10.3 | 38.5 |
| Sanctuary plaza | 0.20 / 0.5 % | 0.04 / 0.1 % | 16.4 | 25.2 | 45.3 | 9.9 | 40.1 |
| Sanctuary shelter | 0.20 / 0.4 % | 0.19 / 0.4 % | 17.5 | 26.2 | 46.6 | 10.0 | 43.3 |

Notes on the table:

- Switching the weather off and on returns the frame to within the control's noise everywhere except the Venice run spot. There it is
  1.3 % of pixels against the control's 0.4 %. Detaching the puddle plugin when off halved the gate's residue; the run's is not
  traced.
- That residue only exists while a weather knob is above 0. At the shipped values nothing mounts.
- Stonerise's arena spot was not shot: the 900 s hold ran out after two spots.

Sound: `beds.ts` `measureBeds`, offline, RMS dBFS.

| | Level |
|---|---|
| Ocean bed | −43 |
| World 1 wind bed | −51.6 |
| Places' wind | −56.2 |
| Crowd | −51.2 |
| Brook | −58 |
| Rain, as first cut | −32.4, now about −43 |
| Storm rain, as first cut | −29.5, now about −39 |
| Thunder peak | −23.2, now about −31 |

Phone rows: `scripts/probes/env-weather/perf.sh`, each world measured the way its own row is. "Storm" means the worst weather with
the beds on and the phone rain sheet on (`env.rainFx` 2). Worst frame per run, one run each.

| Row (budget) | Upright: shipped → storm | Sideways: shipped → storm |
| `venice_hub` (67 draws / 65 meshes / 88 MB / 0 particles; `_perf-sweep`, SEED 7, RASTER 4) | 62 → 63 draws, 31 → 32 meshes, 87 MB, 0 | 67 → **68** draws, 42 → 43 meshes, 87 MB, 0 |
| `adventure-story` (86 / 52 / 48 MB / 80; `w1-rig` JOB=perf, b05-rail and the whole-world sweep) | 66 → 68 draws, 39 → 41 meshes, 37 MB, 48 → 48 particles | 66 → 68, 39 → 41, 37 MB, 48 → 48 |
| Sanctuary (no row; the Adventure bar 450 / 300; `garden-art` JOB=budget, 20 s walk) | 280 → 274 draws, 105 → 105 meshes, 49.6 MB on the GPU count, 0 | 327 → 319, 159 → 159, 49.6 MB, 0 |

- The storm adds no particle and no texture anywhere. The rain is a shader sheet; wet ground and sky are writes to existing
  materials.
- Venice sideways goes over by one draw with the phone rain sheet, so `env.rainFx` ships 1 (desktop and TV).
- `assumption:` the extra draw is the sheet, the only new mesh. The storm at `env.rainFx` 1 on a phone was not measured again.
- Stonerise's +2 draws and +2 meshes with the storm are not traced past the sheet. They are inside the row.
- The Sanctuary's storm walk reads fewer draws than shipped. That is walk-to-walk noise, not a saving.
- As shipped, nothing is mounted, so every row is unchanged.

**Shipped values and why**

- Every weather knob, `env.timeOfDay`, `env.ambientBeds` and `env.storyStorm` ship **0**.
  - The frames show believable overcast, rain, storm and dusk: the sky clouds over and darkens, the ground soaks, and the rain shows
    in front of the camera.
  - None of them is clearly *better* than the hour and sky the owner signed off.
  - Venice's photographed sunset can only be dimmed and clouded, not greyed, so an overcast Venice keeps a dark rose sky.
  - The beds' levels sit under the world bed as meant, but nobody has listened to them yet. They wait for the owner's ear.
- `env.wetGround` ships 2 because it only acts when a world rains, and a world only rains when one of the knobs above is turned up.
  It adds no draw.
- `env.rainFx` ships **1** (desktop and TV): on the Venice hub phone row, sideways, the sheet's draw is one over the budget.

**Flags**

- No tuned feel number changed. Every number in `plan.ts` is this lane's own first cut (`assumption:` marks each look).
- The fog factors per weather unit came down after round 1 of the frames. The first cut washed Venice's far palms and sea into the
  warm haze:

  | Weather unit | First cut | Now |
  |---|---|---|
  | cover | 0.9 | 0.25 |
  | rain | 1.4 | 0.45 |
  | storm | 1.2 | 0.3 |

- The sound came down after the listening check:

  | Sound | First cut | Now |
  |---|---|---|
  | rain gain | 0.05 | 0.015 |
  | storm rain gain | 0.07 | 0.0235 |
  | thunder volume | 0.5 | 0.2 |

- `assumption:` the story storm sits at the hub's Stormside gate (`gate.w2`, (0, 8, 30)), because Chapter 2 (Stormside) is not built.
  It needs Chapter 1 done, and it is weighted away from Stonerise by `stoneriseWeight`.
- Under WebGPU the rain sheet is off (it is a GLSL material). The rest still applies.

## finish-p6, 2026-12-15 (phase 6 of docs/PLAN-FINISH-10PHASE.md: the Sanctuary — the care loop's feel, look and sound, and the garden's phone row)

Group **Sanctuary**. Seven NEW knobs, appended to `lib/feel-panel/knobs.ts`; each 0 (or the old rate) is the garden as it was. No shipped
number changed (`sanctuary.*` knobs above, `life.ts` `TURN_RATE` 6, the care rules, the growth caps, the alignment and apex numbers).
The four that ship 1 were measured on the rig before they were turned on (numbers below); `sanctuary.trainOn` ships 0.

- `sanctuary.bodyTrimOn` **1** (`lib/sanctuary/knobs.ts`, `body.ts` `mergeStill`, `bodyBatch.ts`): each creature's still parts that
  share a material are one mesh (the head, the legs, the tail and the accessory keep their own, because they move), and every eye and
  eye shine in the garden is one thin-instanced draw each. The same vertices in the same places with the same materials
  (`bodyTrim.test.ts` matches every vertex of every body, both ways). The save records nothing about the body, so nothing it records
  changed. With it, the emote signs, the hearts and the ball are drawn into the phone shadow map as movers from the start
  (`ShadowCache.markShadowMover`, trim-3v3's pass-ring precedent): hidden when the cache baked, a sign's first showing re-baked the
  whole garden into the map, the worst frame of every run. 0 = one mesh per part and the old shadow ledger, as before.
- `sanctuary.careAnswerOn` **1** (`lib/sanctuary/careAnswer.ts`): a creature answers every care press on the next frame: its head
  snaps toward you (25 rad/s, at most 1.1 rad off its body) while its body turns at `careTurnRate`, the act starts with a small pop
  (0.22 s, 14 %), and a press it cannot take (a cooldown, no fruit, no room to throw) makes it stop and look at you for 1.6 s. 0 = the
  press only sets the act, and the body turns at the walk's 6 rad/s, as before.
- `sanctuary.careTurnRate` **12 rad/s** (6–30): how fast a creature turns to you while it answers (eating, being petted, turning a
  fruit down, a drill, the first 0.3 s of a fetch, the look after a press it could not take). 6 is the walk's rate.
- `sanctuary.careSoundOn` **1** (`lib/sanctuary/careSound.ts`): each press plays its own short sound, synthesised on the device (a purr
  and "mrrp" for a pet, a crunch and gulp for a fruit, a whoosh and yip for play, a "hup-hup" and ping for a drill, a huff when it is
  full, a soft blip for a press it cannot take), pitched by stage (a hatchling higher). Through the sound effects bus: the SFX volume
  and mute silence it, the ambience bed is never touched. Stand-ins for the recorded set of docs/ART-PROMPTS.md §2d. 0 = silent.
- `sanctuary.careSoundLevel` **1x** (0–2): the care sounds' level on the SFX bus.
- `sanctuary.growthShowOn` **1** (`lib/sanctuary/growthLook.ts`; needs `sanctuary.careOn`): everything a care press writes to the
  save shows on the partner, eased in over about a third of a second: fullness the belly (up to 12 % rounder), mood how high it holds
  its head and how springy its step, affinity how hard it wags or flaps, bond a warm glow, training XP its size between stages (half
  the way to the next stage's size at the end of a stage), and its gains in the line's own place (strength and power: mass; speed
  and agility: longer legs; the rest: a bigger head with its crest). Read from the save, never written to it. Residents and
  visitors keep the body as built. 0 = stage size and line marks only, as before.
- `sanctuary.trainOn` **0**: a Train button on the care card (key T): a short drill by you, two hops and a spin, `CARE_GAIN.train`
  (mood +5, affinity +1, fullness −4, 4 s apart), trained as the climb wall's `board` family inside the same 7 XP a day. 0 because it
  trains the partner, which is the owner's call; the rig measures it with the knob at 1.

**Measured (lane/finish-p6, 2026-12-15).** The standard phone profile (390 × 844 DPR 3, SwiftShader, CPU ×4, RASTER 4, SEED 7,
`?perf=off`, 6 game s) through the esbuild static page (`scripts/probes/finish-p6/run.sh`, port 3973), the fullest garden a save
makes (`seed=1&met=all`: the partner, two residents and every Coast creature, 7 creatures), the worst frame of each run (the phone
rows' own method), 3 runs a side, the page built before this lane against the lane's:

| | draws upright | draws sideways | active meshes | shadow draws (worst) |
|---|---|---|---|---|
| before | 291 / 291 / 291 | 354 / 354 / 354 | 117 / 179 | 215 |
| creature trim only | 242 / 242 / 242 | 290 / 290 / 290 | 98 / 153 | 164 |
| as shipped (trim + shadow movers) | 176 / 176 / 176 | 232 / 232 / 232 | 98 / 154 | 59 |

Steady frame (median): 185 → 136 upright, 251 → 183 sideways. The creatures alone (headless, `scripts/sanctuary-budget-tests.ts`):
110 → 58 meshes. The loaned partner's garden (no save): 130 / 186 draws. The care rig (`scripts/probes/finish-p6/care.mts`, upright,
the virtual clock, `sanctuary.trainOn` 1 for the rig): every press answers inside 3 frames — pet from 101° away: 69° at frame 1, 37° at
frame 2 (the turn seen), 13° at frame 3 (facing), 0° at frame 5, the pet clip and pop on frame 1, the sound on the press frame (0); feed, play, train and a
second pet: facing at frame 1, clip at frame 1, sound at frame 0; a pet inside its cooldown: the "nope" sound at frame 0 and the look
held, no clip (by design). The worst frame over each answer: 148–156 draws upright (hearts included).

Frame time: the before and after pages interleaved in one hold (upright, the same garden, before / after / before / after): work
p50 42.5 / 39.4 / 35.5 / 31.0 ms (CPU ×4, a shared box), so the lane's page is no slower; separate holds read 27–44 ms on either page
as the box's load moved, and are not compared.

## finish-p9, 2026-12-15 (finish plan phase 9: play and edit live in the Studio, and editing by touch; group "Studio · play")

Two switches, both 0, which is today's Studio:

| Knob | Source | 0 (shipped) | 1 |
|---|---|---|---|
| `studio.playHere` | `lib/nexus-studio/playHere.ts` `STUDIO_PLAY_HERE` | no Play here button | the venue toolbar gets "Play here": the target's real mode runs over the 3D view from the open venue, and edits reach it live (`docs/NEXUS-STUDIO.md` §16) |
| `studio.touchGizmo` | `lib/nexus-studio/playHere.ts` `STUDIO_TOUCH_GIZMO` | today's gizmo | on a touch screen: the gizmo at twice the size, with thumb pads |

**How to turn them on.** The feel panel opens only on `/play/<mode>?playtest=1`, so on `/studio` these knobs always read 0.
**`/studio?live=1`** turns both on for that page load.

**New numbers.** These apply only with the touch knob on. All are in the gizmo's own units, so they keep their size on screen.
Each was measured on the rig at 390 × 844 touch (`scripts/probes/finish-p9/play-edit.mts --parts=gizmo`).

| Number | Value | Notes |
|---|---|---|
| `TOUCH_GIZMO_SCALE` | 2 | today 1 |
| `TOUCH_GIZMO_THICKNESS` | 4 | today 2 |
| `TOUCH_PAD_R` | 0.056 | first tried at 0.05: the ground pad measured 42 px |
| `TOUCH_TIP_AT` | 0.17 | first tried at 0.14 |
| `TOUCH_RING_WIDEN` | 2 | |
| `TOUCH_UNIFORM_PAD` | 0.06 | |

**Measured: the largest square a thumb grabs.**

| Handle | Today | Knob on |
|---|---|---|
| Move | 3–6 px | ground 51 px, up 66 px |
| Rotate | 9 px | 57 px |
| Scale | 6 px | 57 px |

**Tried and rejected.**
- Scale and thickness alone gave 9–18 px: Babylon's manager thickness widens a collider by a third at most.
- Widening the colliders themselves buried the handles in one another at the centre: 21–51 px, with the ground pad at 27 px.
- Pads past the x and z arrow tips measured 30–54 px: the z arrow points at the camera and runs off the phone's short 3D view.

So on touch the x and z arrows step aside. The ground pad moves along both, and the phone bar's nudge buttons step along one.
No tuned feel number, no mode, and no budget changed.


## phone-skin2048, 2026-12-15 (the closing finding of "phone-ktx2": the phone face from the skin library's 2048 map; knob `art.phoneSkin2048`, group "Render · edges")

**What it is.** On a phone the player's face and skin are drawn from the skin library's map, put on at runtime
(`playerIdentity` `applySkinMap`): today the 1024² JPEG twin `/models/skins/<skin>-1024.jpg`. With `art.phoneSkin2048` at 1 a phone
wears the 2048² map as a UASTC KTX2 instead, `/models/skins/<skin>-2048.ktx2`. On the GPU it is the same memory as the 1024 JPEG
(ASTC 4×4 at 1 B/px against RGBA's 4: 5.32 MB with mips each). Desktop and TV are unchanged.

**The files** (`scripts/probes/phone-ktx2/skin-ktx2.mts --ship`: the encoder phone-ktx2 measured, UASTC + zstd with RDO 1,
deterministic):

| Skin | `<skin>-2048.ktx2` | today's `<skin>-1024.jpg` |
|---|---|---|
| dark-male | 1,880,897 B (1837 KB) | 47,028 B |
| dark-female | 1,878,243 B (1834 KB) | 40,736 B |
| medium-male | 2,430,595 B (2374 KB) | 65,291 B |
| medium-female | 2,117,593 B (2068 KB) | 49,189 B |
| light-male | 2,383,886 B (2328 KB) | 61,951 B |
| light-female | 2,731,082 B (2667 KB) | 71,287 B |
| **added to `public/`** | **13,422,296 B (12.80 MB)** | |

The detail normal keeps its 1024 JPEG: it is not the face's colour.

**How it loads** (`lib/babylon/core/phoneSkinMap.ts`, pure half `phoneSkinUrl.ts`). The body wears the JPEG first, exactly as today.
The KTX2 starts once the scene is ready (`scene.executeWhenReady`), so it never holds the mode's READY back. Once it is on the GPU
compressed, every material in the scene wearing that JPEG switches to it, and the JPEG is released and disposed (after it has loaded,
so a paint layer reading it has read it). It stays on the JPEG, for good in that scene:
- on a load or decode failure (the texture's onError: a 404, a decoder or worker error);
- on an upload that came out uncompressed (its GL format is 4 B/px);
- on a GPU with no format the decoder can give a UASTC map (ASTC, BC7, ETC2, ETC1, S3TC, PVRTC: with none it would upload 22 MB of RGBA);
- on a flipped map (`invertY`: a compressed map cannot be flipped; every MakeHuman body is glTF, so this does not happen today).
A paint layer (creator paint) reads the skin map's pixels, which a compressed map cannot give back. The KTX2 names its JPEG twin
(`metadata.felReadableTwin`), and `renderPaint` reads that instead: the same pixels it read before. Only the player's body wears the
skin library (the rivals carry their own maps in their files), so a mode loads one KTX2.
**On /try the KTX2 waits for the first dunk** (FDB-4, below): DunkMode's contest set, the moment the soundtrack also waits for,
calls `phoneSkinFirstDunkIn`, and only then does a held load start. The guest dunks in the 1024 JPEG, exactly as before, and the
face sharpens after. Every other page, `/play/dunk` included, loads it once the scene is ready.

**1. The close-up** (`scripts/probes/phone-ktx2/closeup.mjs`, unchanged: the 1v1 through the hoops-gap rig, the phone profile, one
held pose, the camera parked 0.9 m from the head; PSNR of each crop against desktop's map in the same frame; "control" = the file the
player loaded drawn twice, so a number near it is noise). Two runs, each upright and sideways:
- **A.** The page at knob 0, each map swapped into the same frozen frame.
- **B.** The page at knob 1: the frame as the game loads it, against today's JPEG swapped back in.

In run B the skin material's albedo read `/models/skins/light-male-2048.ktx2`, 2048², GL 0x93B0 (ASTC 4×4): the runtime swap
happened.

| Crop | Control | Today (1024 JPEG) | Knob 1 (2048 KTX2) | 2048 JPEG (21 MB on the GPU) |
|---|---|---|---|---|
| A · upright face | 50.7 | 47.8 | **50.9** | 52.2 |
| A · upright shoulders | 51.2 | 48.9 | **51.2** | 52.5 |
| A · sideways face | 57.3 | 52.0 | **54.9** | 57.7 |
| A · sideways shoulders | 58.4 | 50.3 | **53.2** | 59.4 |
| B · upright face | 54.0 | 48.2 | **52.0** | — |
| B · upright shoulders | 55.4 | 49.3 | **52.0** | — |
| B · sideways face | 52.7 | 52.5 | **55.2** | — |
| B · sideways shoulders | 50.9 | 51.5 | **53.2** | — |

The KTX2 is closer to desktop in all eight crops, by 1.6 to 3.8 dB.
- In six of the eight, today's gap to desktop is 2.3 to 8.1 dB beyond the control, and the KTX2 narrows it by 1.6 to 3.8 dB.
  Upright, it reads at the control's own level, which is desktop within the rig's noise.
- In run B sideways the control itself was noisy (50.9 and 52.7), so those two are not beyond the noise; they point the same way.

Visibly, at native pixels (`zoom-*.jpg`): the stubble above the ear and the pores on the temple are there with knob 1 and on desktop,
and smoothed away on today's 1024 map. The detail energy metric (luminance steps ≥ 8) does not move (0.39 → 0.40 upright, 1.61 → 1.62
sideways): the gain is finer than its threshold.

**2. The phone rows** (`_perf-sweep.mts` through `scripts/probes/phase1-close/run.sh`, the rows' own method: the zone page, 390×844
DPR 3 upright and 844×390 sideways, SwiftShader, RASTER 4, SEED 7, 6 game s, `?perf=off`; texture MB in the GPU unit; one run each):

| Row (budget draws / meshes / GPU MB) | Knob | Upright: draws / meshes / GPU MB | Sideways: draws / meshes / GPU MB |
|---|---|---|---|
| `onevone` (126 / 69 / 156) | 0 | 86 / 45 / 133.2 | 98 / 53 / 133.2 |
| | 1 | 86 / 45 / 133.2 | 97 / 52 / 133.1 |
| `threevthree` (208 / 98 / 174) | 0 (control, upright) | 187 / 73 / 169.4 | — |
| | 1 | 186 / 72 / 169.4 | 187 / 73 / 169.4 |
| `threepoint` (264 / 103 / 173) | 1 | 146 / 67 / 161.0 | 236 / 97 / 161.0 |
| `dunk` (155 / 81 / 220; particles 12) | 1 | 81 / 57 / 202.3 | 130 / 76 / 202.3 (particles 4) |
| `venice_hub` (67 / 65 / 88) | 1 | 62 / 41 / 85.7 | 67 / 50 / 85.7 |

Every row is inside its budget at knob 1, both ways. Bodies are under each row's limit too (1v1 4, 3v3 8, 3-Point 8, Dunk 7, hub 1).
The hub's 67 sideways draws are its recorded measurement (67), not the knob's: a texture swap adds no draw.

The knob-0 numbers of the other four rows are in `mobileBudget.json`'s `measured` block (3v3 166, 3-Point 160, Dunk 201, hub 84 MB, read
on earlier builds) and phone-ktx2's hub run (86).

Not swept: the table's other 36 rows, and `sanctuary` (merged in after the sweep; its player is the same hero body). They wear the same one skin library map on the same rule, and the swap costs 0 MB on the GPU
and no draw or mesh (above, and the static guard below).

The draws and meshes do not move with the map (the same material, another texture). The texture count in the GPU unit does not
either: 1v1 133.2 MB at both knobs, upright and sideways. The RGBA count (the old unit) reads 133 → 149, because it prices the
2048² map at 4 B/px.

The static guard `scripts/hoops-phone-budget-tests.ts` now prices the player's skin map by the shipped rule (a KTX2 at the phone's
upload rate). It checks every hoops row with both maps and both kit body files: the 1024 JPEG costs 5.32 MB and the 2048 KTX2 5.32 MB,
with the same draws and meshes, and every row holds.

**3. First load on a phone** (`scripts/probes/phone-skin2048/firstload.mjs`: the zone page opened cold on the phone profile, every
response counted, page and workers, body + headers; to READY, then 12 s of play; the JS is the rig's one bundle, not Next's chunks,
so the difference between the runs is the knob's own cost):

| Mode (phone, upright) | Knob | READY | To READY + 1.5 s | + play | What the knob added |
|---|---|---|---|---|---|
| 1v1 | 0 | 16.2 s | 34,201,793 B | 34,346,206 B (12 s) | |
| | 1 | 15.3 s | 36,585,857 B | 36,796,727 B (12 s) | +2.38 MB to READY, **+2.45 MB in all** (the KTX2 2,384,065 B + the decoder 66,457 B) |
| Dunk | 0 | 13.8 s | 27,255,004 B | 30,197,725 B (12 s) | |
| | 1 | 13.0 s | 27,255,004 B | 32,581,790 B (12 s) | 0 to READY, +2.38 MB in play (the KTX2 arrived after READY; it had not swapped in by 12 s) |
| | 1 (45 s hold) | 15.6 s | 29,705,525 B | 32,648,612 B (45 s) | the KTX2 arrived at 6.4 s, before READY, and swapped in (2048², ASTC 4×4) |

So a mode costs about **2.45 MB more to download** with the knob at 1. That is one skin's KTX2 (1.8–2.7 MB by skin) plus 66 KB of
decoder, which a mode already loading KTX2 art shares. It lands before READY or just after, depending on timing; READY did not move
later in any run. That is under the brief's flag line of about 3 MB per mode, for every skin (the largest, light-female, 2.67 MB).
The rig's light-male is the second largest.

**4. /try's first dunk** (FDB-4: the guest's bar of record is under 8,000,000 B before dunk 1; recorded 7,784,430 B on
2026-10-17, under by 215,570 B). These are production builds of this branch (`next build`, `next start -p 3969`), measured with
`scripts/probes/_dunk1-requests.mts DIRECT=1`'s method and accounting. Two changes were needed to run it here, in a scratch copy;
the repo's probe is unchanged:
- it uses SwiftShader, because the probe's `--use-angle=metal` gives no WebGL on Linux;
- it answers today's age step ("Play without saving"; the year question came on 2026-10-19, after FDB-4) and waits out the start
  card before the inputs. Only the timing changed, not the accounting.

| Build | Before dunk 1 (cold direct /try, to `fel:dunk1-in`) | The KTX2 |
|---|---|---|
| knob 0 (baseline, a temporary uncommitted build) | 15,997,673 B, both runs | not loaded |
| knob 1, the KTX2 loading once the scene is ready | 18,381,840 B (one run) | 2,384,065 B before dunk 1: +2.38 MB |
| knob 1, **as shipped** (/try waits for dunk 1) | 15,997,675 B, both runs | after dunk 1, with the decoder (25 KB) |

Without the wait, the KTX2 lands before dunk 1. Its 2.38 MB is 11 times the bar's recorded margin, so /try now waits for dunk 1.
With the wait, knob 1 costs /try's bar nothing (2 B, a chunk name).

A finding for the owner, not this lane's change: on this rig **today's /try reads about 16.0 MB before dunk 1 at knob 0**, twice
the bar. Before the mark it loads:
- the contest, loaded "behind the intro" (`[DUNK-PRELOAD]`): seven rival bodies, about 3.7 MB;
- `models/meshy/sedan.glb` (2.4 MB);
- `face-cc0/face-rig.bin` (1.4 MB);
- `hoopbus.glb` (0.8 MB).

The rig is slower than the owner's Mac (SwiftShader at 4× CPU), so more of what loads behind the intro lands before the dunk. Its
absolute number is not comparable with FDB-4's. The knob's difference is.

Evidence (`/tmp/claude-0/s/588657014458/scratchpad/phone-skin2048/evidence/`):
- `closeup-{phone,sideways}-{face,shoulders}-knob0-vs-knob1.jpg`: run A (today | knob 1 | 2048 JPEG | desktop).
- `closeup-…-knob1-as-loaded.jpg`: run B (today's JPEG | knob 1 as loaded | desktop).
- `zoom-phone-face-ear-and-hairline.jpg`, `zoom-phone-face-knob1-as-loaded.jpg`, `zoom-sideways-face.jpg`: native pixels at 3×.
- `closeup-k0.json`, `closeup-k1.json`, `firstload-*.json`, `rows-*.jsonl`.
- `dunk1-*.log`: the /try runs above (knob 0, knob 1 before the wait, knob 1 as shipped).

**Decision: the knob ships at 1** (`PHONE_SKIN_2048 = 1`, the knob's default 0 → 1). The brief's three conditions:
- the face is sharper beyond the control: 6 of 8 crops, all 8 point the same way, and the stubble and pores show at native pixels;
- every swept phone row holds, both ways, at the same GPU MB;
- the first-load growth is about 2.45 MB per mode, under the 3 MB flag.

Flags:
- **/try's first dunk** (FDB-4): measured (4. above). The KTX2 would have landed before dunk 1 (+2.38 MB), so /try waits for dunk 1:
  0 B added to the bar. `prefetchDunk` prefetches the JPEG, which is what /try wears to dunk 1.
- Shared file: `lib/babylon/modes/DunkMode.ts` (+2 lines, the import and `phoneSkinFirstDunkIn()` beside `soundtrackFirstDunkIn()`).
- **Today's /try is about 16.0 MB before dunk 1 on this rig at knob 0** (4. above), against the 8,000,000 B bar. Not this lane's
  change; for the owner.
- assumption: the SwiftShader rig stands in for a phone (it takes ASTC). A real phone's GPU picks its format by the same tree,
  and with no compressed format at all it stays on the JPEG.
- One sweep run per side; the close-up was run twice (A and B).

## city-c3, 2026-12-15 (WORLD-LOCATIONS-SPEC phase C3 "the real services"; owner pick 4 "Real services" 2026-12-07 and card 2026-12-08 pick 6; group "City · services")

**What you can do now** (still on `/play/city`; every menu still opens every page directly: the city is never a step in front):
- **Façades and door cards** (spec §5.3: "phase 3 may ship them as a façade and a door card, with the room behind added later").
  Nineteen places that were dark arches in C2 are lit, on the exact slots their arches had: thirteen doors (a lit frame, an
  awning, a sign band) and six open-air stands (two posts, a board, a roof, a header).
  - **Hearth Market**: the Fuel Counter, the Market Hall, the Late Bowl, the Bazaar, Shard & Coin, the Ledger House, the Boost
    Counter, the Pressroom.
  - **Dawnline Campus**: Dawnline Fitness, the Measuring Field, the Recovery Room, the Playbook Library, the Coach House, the Coach
    Office, the Camp Grounds, the Drill Court.
  - **The Commons**: the Fitness Trail. **Crossroads Court**: the Callboard, the Inkstand.
- **Walk into the gold ring** and the card names the place, says one line, and offers its real pages, one tap each (two columns
  when there are more than two). The tap goes straight to the page with `?from=city&spot=<place>` and leaves the return mark
  (`fel.city.return`, 3 h, as for the games). No page was changed: prices, terms, payments, the legal and policy text, and every
  sign-in, age and coaches-only gate are the page's own. The city shows no price.
  - Cards with a note: the Fuel Counter ("keeps its own rules for under-18s"; food is flavour, no buff), the Recovery Room
    ("estimated engagement, never a clinical measure"), the Coach Office ("For coaches. Each page checks who you are."), the
    Coach House (prices and terms are on its pages), the Camp Grounds (facilitators and guardian consent are on its pages).
  - A page whose server switch is off (and so 404s) is not offered: the Callboard's `/live/schedule` while
    `isLiveStreamScheduleEnabled` is off, the Coach Office's `/coach/dashboard` while `isCoachStoreEnabled` is off.
- **"Back to the city"**: a small chip (bottom left on a phone, under the header on desktop) on a page a service door opened, and
  on the pages under it. It comes from the `?from=city&spot=` query, or from a fresh return mark naming a service door while you
  are still on its pages. Leaving those pages spends the mark; the chip is nowhere else (a game's mark is never touched: the end
  screen keeps its own way back). The sign-in pages keep the mark, so a door to a signed-in page still brings you back.
- **The map** draws each service door as a dot in its awning colour.

**How it is built.** `lib/adventure/city/cityServiceLinks.ts` (the cards, their pages and the chip's rules; no imports, so the root
layout's chip stays small), `cityServices.ts` (where each door stands, its ring and its back spot, its boxes). The doors take their
dark arches' slots (`archSlotOf`), so no arch moved; with `city.services` on, those arches leave the arch list. The façades are
vertex colour in the ONE far mesh (no draw added by construction: +4,012 triangles over C1 with C2's doors and arches and C3's
façades, under the 4,500 cap of `scripts/city-budget-tests.ts`; the services' façades replace their arches, so C3's own share is
+320). The façades are not solid. The gold rings are instances of Venice's ring master. **The services' nineteen rings are drawn
only on the near pieces**: with every ring always on, the Fitness Trail measured +17 active meshes sideways (37 of 56); with the
near rule, it reads exactly its before. The chip (`components/shell/city-back-chip.tsx`) is mounted once in `app/layout.tsx`
(a commented one-line hook) and loads the feel panel only when it would show. No new database table, no new file loaded, no food
buff, no ad, no promo.

**Knob** (new, group "City · services"):

| Knob | Ships | 0 = |
| `city.services` | **1** (measured, below) | C2's city: the nineteen places are dark arches again, and no page shows "Back to the city" |

**Phone numbers** (the mobileBudget profile through the esbuild page, `scripts/probes/city-shell/perf.sh` on :3973: 390 × 844
upright and 844 × 390 sideways, DPR 3, mobile tier, 4× CPU, SwiftShader, SEED 7, 6 game seconds, worst frame), with
`render.phoneSharpen` at its shipped value. Before = the same page with `city.services` 0 (C2's city).

| Where | Before: upright · sideways draws / meshes | C3 shipped: upright · sideways | Texture MB | Bodies · particles |
| Venice today (`venice_hub`, the control) | — | 54 / 31 · 62 / 42 (worst 62 / 41 · 67 / 50) | 86.7 | 1 · 0 |
| Crossroads Court, the square | 38 / 15 · 43 / 20 (worst 40 / 17 · 46 / 24) | 38 / 15 · 43 / 20 (worst 40 / 17 · 46 / 24) | 87.8 | 1 · 0 |
| Beside the Callboard (Crossroads) | 39 / 16 · 39 / 16 (worst 40 / 16 · 40 / 17) | 40 / 17 · 40 / 20 (worst 40 / 22 · 41 / 25) | 87.8 | 1 · 0 |
| Beside the Bazaar (Hearth Market) | 39 / 16 · 40 / 17 (worst 41 / 17 · 44 / 23) | 39 / 16 · 40 / 17 (worst 41 / 17 · 44 / 23) | 87.8 | 1 · 0 |
| Beside Dawnline Fitness (Dawnline Campus) | 40 / 17 · 40 / 17 (worst 42 / 17 · 42 / 18) | 41 / 19 · 41 / 20 (worst 43 / 21 · 43 / 23) | 87.8 | 1 · 0 |
| Beside the Fitness Trail (the Commons) | 41 / 18 · 42 / 20 (worst 47 / 19 · 47 / 23) | 41 / 18 · 42 / 20 (worst 47 / 19 · 47 / 23) | 87.8 | 1 · 0 |

Each cell is the run's typical frame, then its worst frame. With the services' rings always on (the first cut, not shipped), beside
the Callboard read 40 / 20 · 40 / 26 and beside the Fitness Trail 41 / 21 · 42 / 37: the near-only rule took those back to the
table's numbers.

Row `city` (budget 76 draws, 56 active meshes, 88 MB, 2 bodies, 0 particles): worst frame anywhere in the city **47 / 25**, 87.8 MB, 1 body, 0 particles — inside, both ways. Row `venice_hub`
(67 / 65): 62 / 42, worst frame 67 / 50 — the same as with C3 off (Venice's own frame; C3 draws nothing in Venice), and its worst
frame sits on the row's 67 draws, as it did before this lane, inside. No budget raised; `mobileBudget.json` untouched. **Flag:** frame time on this rig is box noise; a
real-phone walk is still the judge.

**Evidence** (phone, 390 × 844): the cards of the Bazaar, Shard & Coin, the Fuel Counter, Dawnline Fitness, the Recovery Room, the
Coach Office (with the coach switch on), the Callboard and the Inkstand; a tap on the Bazaar's page (to `/market?from=city&spot=
mk.bazaar`, mark left); `city.services` 0 (the Bazaar's dark arch); the map's service dots; the chip from the query, from a mark
(the Ledger House on `/wallet/history`), with neither (no chip) and with the knob at 0 (no chip). Rig:
`scripts/probes/city-c3/` (`ui-build.mjs`, `ui-shots.mjs`; the pages a door opens are stand-ins there: only the chip is shipped).

**Flags and assumptions.**
- Flag (a test changed, not relaxed): `lib/adventure/city/cityDoors.test.ts` expected `cityDoorsOn()` to equal C2's switch set;
  it now includes `services: true` (the new switch ships on). Every C2 field is still asserted.
- Flag: `scripts/city-budget-tests.ts` measures the shipped mix (C2's doors and arches plus C3's façades) against the same 4,500
  cap, adds a CONTROL that the services' façades are in the far mesh, and two checks for the near-only rings (a mutation check
  made the second fail with the line commented out).
- `assumption:` the Juice Shack (`ven.juice`), the spec's fourth restaurant, stands in Venice, whose places are Venice's own code:
  left for a Venice lane.
- `assumption:` the Coach Office's door shows to everyone and says "For coaches"; each coach page checks who is a coach.
- `assumption:` `/coaches` (404 while the coach marketplace is off) and `/press/receipt` (a checkout's return page) are reached from
  their own pages, not from a door; pages with an id in the route are reached from their lists.
- The Playbook Library does not offer `/teach/motion`, though the spec card lists it: it is held dark for the owner's sign-off
  (`lib/nav/reachability.test.ts` HOLD; `components/motion-lesson/motion-player.test.tsx` fails if anything links to it).
  `lib/adventure/city/cityServices.test.ts` now reads that HOLD list and fails if any door offers a held page.
- `assumption:` a door opens its page directly (not through the sign-in page): the page's own gate decides, as from any menu.
- No tuned feel number changed. No new database table, no schema, no Prisma, no dependency, no deploy file, no price, no legal text.

**What is left of C3.** The rooms behind the doors (the spec puts the shared interior kit in phase 4; the doors work without
them); the Juice Shack; name signs on the façades (the city's sign atlas is full and its texture sits at the row's 88 MB); the
owner's walk on a real phone.

## city-c4b, 2026-12-16 (WORLD-LOCATIONS-SPEC phase 4 part B "the cards, the Nexus and the house screens"; owner picks 2026-12-07 and 2026-12-07 later "in-house promos only"; group "City · cards and Nexus")

**What you can do now** (still on `/play/city`; every menu still opens every page directly: the city is never a step in front).
C3's door and card machinery, not a second one: each place is a façade on the slot its dark arch had, with a gold ring and a card
whose buttons open the real pages directly (`?from=city&spot=<place>`, the return mark, the "Back to the city" chip). No page
changed; no price, no card of anyone, no ad.
- **Evolution Hall `[PLACEHOLDER]` and its wings** (Crossroads Court, `city.cards`): the hall (your card in the editor, your
  profile), the Frame Walls (the ladder; the frames fill when the owner picks the featured cards), the Print Studio (design your
  card), the Challenge Kiosks (your challenges; a challenge keeps its own rules), the Teacher Wing (teach, courses, coaching;
  booking, prices and terms stay on those pages), Made by Players ("opening soon": publishing). No card of anyone is framed, so no
  under-18 card can be; the boost cards stay at C3's Boost Counter (never on a Creator Card wall).
- **The Nexus `[PLACEHOLDER]` campus shell** (Soundcheck Row, `city.nexus`, shipped 0, below): the campus, the classroom and the
  help desk open their pages to everyone; the Build Floor, the Idea Wall, the Parts Library and the Launch Pad say "open soon" to
  everyone and link nothing: `/studio` is HOLD (deliberately unlinked), so their buttons wait for the owner to lift it. The arcade and the jam stage open
  soon (no page lists made games yet). A closed room is a door frame in the campus colours round a dark opening, with no gold ring.
- **The Broadcast House `[PLACEHOLDER]` and the house screens** (`city.promos`): the house on the square (the Live page, the
  schedule while its switch is on), the Show Board beside it, the Tall Screen's foot, four billboards (the square, Soundcheck Row,
  Hearth Market, the Commons) and a stop panel at each of the twelve city stops. Each screen shows one house promo of the day and
  its button: a real page, or a place of the city (the city fast-travels you to that stop). No video (phase 8).
- **The promo list** is `lib/stream/program-guide.ts` `AD_SLOTS`, six new entries with `placement: 'city'` and `label: 'FEL'`
  (your Creator Card, the Commons Courts, the Stonerise gate, a challenge, the Playbook, the channel), picked by weight and the UTC
  day (`pickCityPromo`): the same for everyone, nothing personalised, nothing tracked, no third party. `pickAd` never picks a
  `city` slot, so the Live tab is exactly as before (a test checks 334 seeds).

**How it is built.** `lib/adventure/city/cityServiceLinks.ts` (the cards, in their own block: the chip must stay import-free),
`cityHouse.ts` (where the Show Board, the Tall Screen's ring, the billboards and the stop panels stand: the first spot outward from
the anchor on open ground of its own district, 8.5 m from every other ring, 6 m from a stop's arrival point, with a clear way
back; and the day's promo), `cityServices.ts` (the same `cityServiceDoors` and far-mesh boxes, each house card under its switch).
Small commented hooks: `DoorsOn` gains `cards`, `nexus`, `promos`; `cityArches` takes the built house places out of the arches;
`cityReturn` knows their spots; `CityMode` (no gold ring for a closed room; the way back finds every house spot); the stage shows the promo and "open soon". Everything is vertex colour in the far mesh: no draw, no
texture, not solid. **Rooms are not built**: the shared interior kit is city-c4a's; `origin/lane/city-c4a` landed at the very end
of this lane and is merged in (both lanes' hooks kept), but no room of this lane is built on it yet; the doors work without rooms (§5.3).

**Knobs** (new, group "City · cards and Nexus"):

| Knob | Ships | 0 = |
|---|---|---|
| `city.cards` | **1** (measured, below) | Evolution Hall and its wings are dark arches again |
| `city.nexus` | **0** (see the finding) | the Nexus's nine places are dark arches |
| `city.promos` | **1** (measured, below) | no house screens; the Broadcast House a dark arch |

**Phone numbers** (the mobileBudget profile through the esbuild page, `scripts/probes/city-shell/perf.sh` on :3903: 390 × 844
upright and 844 × 390 sideways, DPR 3, mobile tier, 4× CPU, SwiftShader, SEED 7, 6 game seconds). Before = the city with the three
switches 0 (C3's city); after = all three on. Each cell is the run's typical frame, then its worst frame (draws / active meshes).

| Where (`perf.sh` key) | Before: upright · sideways | After: upright · sideways | Texture MB | Bodies · particles |
|---|---|---|---|---|
| Beside Evolution Hall (`eh`; the wings, the Broadcast House, the Show Board) | 40 / 18 · 40 / 22 (worst 42 / 19 · 42 / 25) | 40 / 19 · 40 / 26 (worst 42 / 23 · 42 / 30) | 87.8 | 1 · 0 |
| The Tall Screen's foot (`bt`; the square's billboard, the stop panel) | 39 / 16 · 40 / 16 (worst 40 / 17 · 41 / 18) | 39 / 16 · 40 / 17 (worst 41 / 17 · 42 / 18) | 87.8 | 1 · 0 |
| Hearth Market's stop panel (`sp`; its billboard) | 38 / 15 · 40 / 17 (worst 40 / 16 · 42 / 18) | 38 / 15 · 40 / 17 (worst 41 / 18 · 42 / 20) | 87.8 | 1 · 0 |
| The square (`cx`) | C3: 38 / 15 · 43 / 20 (worst 40 / 17 · 46 / 24) | 39 / 16 · 43 / 24 (worst 41 / 18 · 46 / 29) | 87.8 | 1 · 0 |
| Beside the Nexus campus (`nx`) | 41 / 19 · 43 / 21 (worst 47 / 20 · **72 / 60**) | 41 / 19 · 43 / 24 (worst 47 / 21 · **72 / 63**) | 87.8 | 1 · 0 |
| Merged with city-c4a, as shipped (no `?feel`): beside Evolution Hall (`eh`) | | 40 / 19 · 40 / 26 (worst 42 / 23 · 42 / 30) | 87.8 | 1 · 0 |
| Merged, as shipped: beside the Broadcast House (`bh`; the Show Board) | | 40 / 22 · 41 / 34 (worst 42 / 25 · 43 / 36) | 87.8 | 1 · 0 |
| Merged, as shipped: the square (`cx`) | | 39 / 16 · 43 / 23 (worst 40 / 18 · 46 / 28) | 87.8 | 1 · 0 |

Row `city` (76 draws, 56 active meshes, 88 MB, 2 bodies, 0 particles): with Evolution Hall and the house screens, the worst frame
measured is **46 / 30**, 87.8 MB, 1 body, 0 particles — inside, both ways. `mobileBudget.json` untouched; no budget raised.
The far mesh: +370 triangles with all three on (4,382 over C1, under the C2 guard's unchanged 4,500); `city.cards` +80,
`city.nexus` +60, `city.promos` +230; a closed room costs nothing over its arch.

**Finding (the Nexus ships 0).** Arriving beside the Nexus campus (`?spot=nx.campus`, 320, −218: Soundcheck Row's west end, about
285 m from Venice's park, inside Venice's 360 m unload distance), the sideways run's worst frame is 72 draws / 60 active meshes
**with the house off** — over the row's 56 meshes before this lane added anything; its typical frame is 43 / 21. With the Nexus on
it read 72 / 65 (the closed rooms' rings), then 72 / 63 with them removed (the three open doors' rings and Soundcheck's billboard
and stop panel). So `city.nexus` ships **0**: the spot is outside the row whatever this lane does, and only the Nexus would bring a
player there by a way back. The cause looks like Venice still drawn from Soundcheck Row's west end for a moment (C1 measured 76 / 56
at Soundcheck with "Venice 306 m off: still drawn"); a city-streaming lane should look at it. Then set `city.nexus` 1 and
re-measure. **Flag:** frame time on this rig is box noise; a real-phone walk is still the judge.

**Evidence** (phone, 390 × 844, lane scratch `city-c4b/evidence/`): the cards of Evolution Hall, the Print Studio, the Teacher Wing,
the Frame Walls, Made by Players (open soon), the Nexus campus, the classroom, the Build Floor (open soon), the Broadcast House, the Show Board, the Tall Screen, a billboard, a stop panel and a promo's tap; the knobs at 0 (Evolution
Hall's dark arch); the map's dots; the chip on a page the Print Studio and a billboard opened. Rig: `scripts/probes/city-c4b/`
(C3's).

**Flags and assumptions.**
- Flag (tests changed, not relaxed): `cityDoors.test.ts` and `cityServices.test.ts` expect `cityDoorsOn()` to carry the three new
  switches at their shipped values; every C2 and C3 field is asserted as before.
- Flag: the brief said the "Build your Creator Card" promo links to `/cards`. `lib/stream/program-guide.test.ts` (lane/adv-phone,
  2026-12-08) pins the Live tab's promo to `/profile/edit#card`, the card editor, because `/cards` is the boost-card shelf where no
  Creator Card can be made (spec §4c: boost cards never share a wall with Creator Cards). The city's promo opens the editor too.
- Flag: `/studio` is held dark (`lib/nav/reachability.test.ts` HOLD, "deliberately unlinked"). A first cut offered it behind the
  Studio's own audience gate; the HOLD guard caught the link in the source, so the benches now link nothing and the city page reads
  no Studio gate. `cityHouse.test.ts` holds that. Lifting the hold is the owner's call.
- Flag: the far-mesh guard's 4,500 triangles are shared with city-c4a; this lane uses 370 of the 488 C3 left (310 as shipped). The
  second of the two lanes to merge must re-measure against the same cap. Merged with city-c4a: every C4 switch on at once (the house
  and the arts) is 4,492 of the 4,500 (`scripts/city-budget-tests.ts` checks it); there are 8 triangles left for anything else.
- `assumption:` the Show Board and the Tall Screen carry the day's house promo beside their own Live page buttons.
- `assumption:` "open soon" rooms (the Studio's benches, publishing, the jam stage) are closed doors, not
  dark arches: their card says what they are and that they open soon.
- `assumption:` a promo for a place of the city is written as `/play/city?at=<stop>` (a real route) and, in the city, fast-travels.
- `assumption:` the Help Desk opens the coaching pages; the owner's own coach page has an id in its route, reached from there.
- No tuned feel number changed. No new database table, no schema, no Prisma, no dependency, no deploy file, no page, no price, no
  legal or policy text.

**What is left.** The rooms of the hall, the campus and the house on city-c4a's interior kit (merged here, not yet used); `city.nexus` on after the Soundcheck finding; the Voice Booth Wall, the
Set and the Green Room (phase 8, with the channel on screens and video); the Frame Walls' featured cards (the owner's picks; a list
read would need the CARD-SAFE-1 lookup); the arcade, the jam stage and Made by Players once publishing lists games; the owner's
walk on a real phone.

## trydunk-bytes, 2026-12-16 (FDB-4: /try's first dunk under 8,000,000 B; phone-skin2048's finding 4; no knob)

**What changed.** On `/try` only, the contest's preload (knob `dunk.preloadSet`, on since 2026-12-02) now waits for the first dunk.
Since that flip it loaded behind the intro and held the guest's first runways ("Getting the contest ready") until it was in: his
body, the venue's dressing (the parked bus and sedan, the racing props, the pier and the sail boards), the onlookers and the
finalists, seven rival bodies in all. That is what put /try at twice the bar on the cloud rig. On /try it now starts at the contest
set's `fel:dunk1-in` mark, released by the same hold the soundtrack (FDB-2) and the 2048 skin (phone-skin2048) wait on:
`lib/babylon/core/firstDunkHold.ts`, phone-skin2048's hold moved to a shared home unchanged. `/play/dunk` and every other page
preload at once, as before. The preload itself is unchanged: once released it holds the guest's next run until it is in, as it
holds the first run elsewhere.

**How it was measured.** `scripts/probes/_dunk1-requests.mts DIRECT=1`, the FDB-4 method and accounting, now runnable here (below),
against a production build of this branch (`next build`, `next start -p 3933`), cloud rig: SwiftShader, 393×852 DPR 3, 9/1.5 Mbps at
150 ms, 4× CPU. Two runs each.

| Build | Cold direct /try → `fel:dunk1-in` | Run 1 / run 2 |
|---|---|---|
| Before (`2a07167e`, the preload behind the intro) | **16,001,650 B** | the same both runs |
| After (the preload waits for the mark on /try) | **8,913,681 B** (−7,087,969 B) | the same both runs |
| Experiment, not shipped: the face rig waits too | 7,423,245 B (−1,490,436 B more; 576,755 B under the bar) | the same both runs |

Before, the biggest files ahead of the mark: `sedan.glb` 2,457,810 B, `face-rig.bin` 1,482,555 B, the Babylon chunk 1,100,595 B, the
player's body 1,066,220 B, `hoop.glb` 885,671 B, `hoopbus.glb` 844,466 B, then seven rival bodies (mako, umber, jinx, ace, bolt,
volt, grit: 3,756,073 B). After: the face rig, the Babylon chunk, the body, the hoop, the palms (507 KB), the ball (280 KB), the
crest on the age step (245 KB); the JavaScript is 3.32 MB of the 8.91 MB. No rival, bus or sedan is requested before the mark; jinx
(his body) is the first GLB after it (+24 ms, +18 ms). No song preview before the mark, no babylonjs.com request, in all four runs.

**What the guest sees before the mark.** The same scene: the court, the hoop, the stalls, the palms, the boardwalk crowd and you
(`evidence-pre-mark-base-vs-try.jpg`: the frame after the start card, before | after | the pixels that differ). None of the deferred
dressing was in frame before the mark in either build. Two things differ, both the preload's own:
- the "Getting the contest ready" card is not on screen before the mark (before, it sat over the scoreboard from the first runway);
- the first runways are not held for it, so dunk 1 comes sooner (READY 32.7 / 31.3 s before, 26.4 / 23.8 s after on this rig).

After the mark, the card shows during his first turn while the set loads (15 % at +2 s, 65 % at +12 s on this rig), and the guest's
next run waits for it ("THE CONTEST IS GETTING READY"), as the first run did before. His body comes first; his turn waits for it, as
FIRST-DUNK-BUDGET shipped it.

**Not under the bar yet: 8,913,681 B, 913,681 B over.** What is left before the mark is what dunk 1 draws, plus the CC0 face rig
(`face-rig.bin`, 1,482,555 B). The face rig is the player's own face on a phone (blinks, eye looks, the mouth: `art.faceRig` and
`art.faceLife`, both 1), and it is on screen from the first frame, so it stays (the brief's rule: what the guest sees before dunk 1
does not change). Measured as an experiment (uncommitted, `experiment-face-rig.patch`: `prefetchFaceRig` waits on the same hold):
7,423,245 B both runs, under the bar by 576,755 B. The cost: on /try the player's face would not blink or move until the mark, and the
face rig's shader variant would compile on the player mid-night instead of in the load. That is the owner's call, not this lane's.

**The probe** (`scripts/probes/_dunk1-requests.mts`), the accounting unchanged:
- `ANGLE=` picks the GL backend: metal on a Mac, swiftshader elsewhere (`--use-angle=metal` gives no WebGL on Linux);
- it answers today's age step the way a guest who does not save does ("Play without saving") and taps the start card until it goes;
- `next start` needs `NEXTAUTH_SECRET` in production: the header comment says to pass a throwaway value inline, for the local server
  only, never a real secret and never in a file;
- `OUT=` writes every response before the mark (url, bytes, start), `SHOTS=` the frames before and after the mark.

**The guard** (`lib/babylon/modes/dunkTryHold.test.ts`, no browser): the hold's rule (/try until dunk 1, nowhere else, one release
for the skin and the contest), the preload's first step is the hold (nothing is held, fetched or set up before it), the contest set
releases it right after its mark, and /try's prefetch list (the age step's files) carries no rival body, bus or sedan.

**A finding, not changed (every page, not only /try):** on a device slower than the preload's 20 s cap (`PRELOAD_CAP_MS`) the card
"Getting the contest ready" never leaves. The cap lifts the hold and clears the card, then the preload's later steps write its
progress again (0.5 → 1), and nothing clears it a second time: on this rig it sat at 100 % for the rest of the night, through the
cut (base run, frames 3 and 4). A one-line fix (no progress once the hold has lifted) would change `/play/dunk`, which this lane may
not; for the owner.

Evidence (`/tmp/claude-0/s/588657014458/scratchpad/trydunk/`): `dunk1-{base,try,face}-run{1,2}.{log,json}` (every response before the
mark), `shots-*/` (the frames), `strip-base-run1.jpg`, `strip-try-run1.jpg`, `evidence-pre-mark-base-vs-try.jpg`,
`experiment-face-rig.patch`.

Flags:
- No tuned feel number changed, no knob added (the brief: none is needed unless a deferral is visible). The preload's own timing on
  /try moves from the first runway to the mark; on every other page it is unchanged.
- Shared files: `lib/babylon/modes/DunkMode.ts` (+1 import, +9 lines at the top of `preloadContestSet`), `lib/babylon/core/phoneSkinMap.ts`
  (its hold moved to `firstDunkHold.ts`; the same exported names and behaviour; `phoneSkinMap.test.ts` unchanged).
- `assumption:` "what the guest sees before dunk 1" is the scene, the player and the HUD's content; the loading card and the held runway
  are the preload's wait, not content, so removing them before the mark is the point of the change, not a visible change to undo.
- `assumption:` the mark is where the contest set starts (the first quiet beat after your first dunk is in, in practice his first
  turn), as FDB-2 defined it; this lane did not move it.
- The rig is slower than the owner's Mac; the absolute numbers are this rig's. The difference is the change's.

## city-c4a, 2026-12-16 (WORLD-LOCATIONS-SPEC phase 4 part A "the arts and the party", and §5.3 the shared interior kit; owner card 2026-12-08 pick 6; group "City · arts")

**What you can do with the switches on** (`/play/city` only; every menu still opens every page and game directly: the city is
never a step in front):
- **Façades and door cards** on the slots the dark arches had (no arch moved): Soundcheck Row's Groove Academy, the Cypher, the
  Read, the Scene Vault, Deep Crates, the Maker Loft, the Chair and the Night Rooftop; the Commons' lawn (an open-air stand), the
  bandshell (a shell) and the clubhouse (a house); Venice's stage, screen and arcade, on the seam street at Venice's own spots' x
  (Venice's park and `VeniceHubMode.ts` are untouched).
- **Walk into the gold ring** and the card names the place, says one line, and offers its real pages and games, one tap each
  ("Play Groove Academy", "Your party", ...). A game goes through the city's own launch (`cityNavigationHref`: its end screen
  brings you back beside the door); a page gets `?from=city&spot=<place>` and the return mark, as C3's doors. No page was changed:
  every sign-in, age and price rule is the page's own. A door to a page that does not exist yet (`/create/scene`, `/create/music`)
  is not offered; the arcade's homebrew shelf is not linked from the city (its own F2 hardening keeps its path in its own files).
- **Story gates** (the spec's `unlock`): C2's rule. With `world.lifeOn` on, a place whose chapter is not reached is drawn dark
  and its card says "Its lights come back with Chapter N. The door is open now." — the door still opens (§2: never refuse play).
  With `world.lifeOn` off (it ships off), every door is lit.
- **Go inside** (`city.artsRooms`): nine places have a room — seven on Soundcheck Row (all but the Night Rooftop, a roof), the arcade
  and the clubhouse. The screen fades (220 ms), you stand inside the door facing the desk; walk to the desk's ring for the same card,
  and to the way-out ring by the door for "Step outside", which puts you back on the street beside the door. A save while
  inside saves the door's way back, never the room.
- **The map** draws each arts door as a dot.

**The shared interior kit** (`lib/adventure/city/interior/`; city-c4b builds its rooms on it): `roomKit.ts` is pure — a room is
a size, a palette (floor, wall, trim, accent, lit) and items from 19 kinds (counter, shelf, chair, table, screen, light, stage,
rug, rack, mirror, booth, speaker, cabinet, seats, locker, crate, bench, board, plant), each turned 0–3 quarter turns; it gives
the boxes and quads to draw (walls face inward only, so the camera sees in from outside them), the solids (walls, the door wall
closed, tall items; low ones stepped on), and the desk and way-out rings. `roomView.ts` draws a room as ONE mesh with one
material, vertex colour, a self-light lift, no texture and no file (rooms here are 312–802 triangles; the kit's cap is 6,000).
`cityRooms.ts` builds the room at a bay off the map (x 1152, z 600), switches the city's and Venice's roots off while you are
inside, gives the world the room's ground and walls, and puts you back beside the door on the way out (a fast travel from inside
closes the room too).

**How the doors are built.** `lib/adventure/city/cityArtsLinks.ts` (the cards), `cityArts.ts` (where each stands, its ring, its way
back, its boxes, its room). The façades are vertex colour in the ONE far mesh, and most reuse the dark arch's own four boxes
recoloured (net 0 triangles): the far mesh grows +110 triangles over C3 (14,570 → 14,680; `scripts/city-budget-tests.ts` caps it
at C1 + 4,500 = 15,058, a cap city-c4b shares). Not solid, like C3's. **The arts' rings show only within 24 m of the player**
(`ARTS_RING_SHOW_M`, `cityView` `closeRings`): on C3's near-only rule, Soundcheck Row's eight rings were all on in a sideways
view, +5 active meshes typical; within 24 m at most three show anywhere (the Venice seam's three), and your own ring always shows
from its way back.

**Knobs** (new, group "City · arts"):

| Knob | Ships | 0 = |
|---|---|---|
| `city.arts` | **0** (see the phone numbers: the row is already over at one place with it off) | C3's city exactly: the fourteen places are dark arches (tested) |
| `city.artsRooms` | **0** (needs `city.arts`) | the doors work, no "Go inside" |

**Phone numbers** (`scripts/probes/city-c4a/perf.sh` on :3935, the mobileBudget profile through the esbuild page built from
`scripts/probes/city-c4a/entry.mjs`: 390 × 844 upright and 844 × 390 sideways, DPR 3, mobile tier, 4× CPU, SwiftShader, SEED 7,
6 game seconds). Each cell: the typical frame, then the worst frame, as draws / active meshes. Before = the same page with
`city.arts` 0 (today's city); after = `{"city.arts":1,"city.artsRooms":1}`. Texture 87.8 MB, 1 body, 0 particles, 0 page
errors in every run.

| Where | Before: upright · sideways | After: upright · sideways |
|---|---|---|
| Soundcheck Row's stop | 40 / 17 · 43 / 19 (worst 47 / 19 · **77 / 56**) | 40 / 17 · 44 / 19 (worst 47 / 19 · **77 / 56**) |
| Beside Groove Academy (Soundcheck) | 41 / 19 · 43 / 21 (worst 47 / 20 · **68–69 / 57–58**) | 41 / 19 · 43 / 22 (worst 49 / 21 · **69 / 59**) |
| Beside Venice's stage (the seam street) | 60 / 36 · 67 / 52 (worst 71 / 45 · 74 / 54) | 59 / 36 · 67 / 52 (worst 71 / 45 · 74 / 55) |
| Beside the bandshell (the Commons) | 43 / 20 · 43 / 22 (worst 50 / 21 · 51 / 28) | 44 / 21 · 43 / 24 (worst 50 / 23 · 51 / 28) |
| Beside the clubhouse (the Commons) | 42 / 19 · 43 / 22 (worst 48 / 21 · 51 / 28) | 42 / 19 · 43 / 23 (worst 48 / 22 · 51 / 28) |
| Inside Groove Academy's room | — | 36 / 13 · 38 / 15 (worst 42 / 16 · 42 / 16) |
| Inside the arcade's room | — | 36 / 13 · 38 / 15 (worst 42 / 16 · 42 / 16) |
| Inside the clubhouse | — | 36 / 13 · 38 / 15 (worst 42 / 16 · 42 / 17) |

The first cut (every arts ring on the near-only rule) read beside Groove Academy 43 / 26 sideways typical and 68 / 63 worst; the
24 m rule took it to the table's numbers.

**Why the switches ship 0.** Row `city` is 76 draws / 56 active meshes. **With the arts off, today's city already reads over it
sideways on Soundcheck Row** — 77 / 56 at the stop, 68–69 / 57–58 beside Groove Academy — on the frames where the camera faces
west: Venice's whole scene is drawn there (about 400 k vertices), because Soundcheck stands inside `VENICE_SHOW_M` (320 m from
Venice's park; `CityMode.ts`, city-shell's tuned number, not changed here). The arts add 0 draws and at most 1 active mesh to
those frames (their own ring), and nothing measurable anywhere else; the rooms are far inside (42 / 17 worst). The rule is
"ship 1 only if measured inside", and on those frames the after is not, so both switches ship 0 and this is a **finding for the
owner**: once the Soundcheck frame is back inside the row (for example Venice hidden from further in, which is a feel call on
city-shell's number), `city.arts` and `city.artsRooms` are one constant each in `lib/adventure/city/cityUi.ts` (and the two
`cityDoorsOn()` equality tests in `cityDoors.test.ts` and `cityServices.test.ts` then gain `arts: true`). Row `venice_hub`
untouched: the arts draw nothing in Venice's park. No budget raised; `mobileBudget.json` untouched.

**Evidence** (phone, 390 × 844, `/tmp/claude-0/s/588657014458/scratchpad/city-c4a/evidence/`, rig `scripts/probes/city-c4a/`
with city-c3's `ui-build.mjs`): the cards of Venice's stage, the arcade (with "Go inside"), the bandshell, the clubhouse, the
Read and the Night Rooftop; Groove Academy's door, inside its room, its desk's card, its way out and back on the street, and the
arcade's; a tap on Groove Academy's game (to `/play/music?from=city&spot=sr.studio`, the return mark left); `city.arts` 0 (the
dark arch); the map's arts dots. The rig has no story state, so `world.lifeOn` draws no place dark there: the drained card is
covered by `cityArts.test.ts`, not a picture. The shots found the studio's chair (not solid) beside the desk's ring, walked into
and hiding the player's legs at the desk: it now stands behind the counter, and `roomKit.test.ts` keeps every walk-through piece
out of a metre round each desk's ring.

**Flags and assumptions.**
- New tuned numbers (nothing changed from before): `ARTS_RING_SHOW_M` 24 m, `ROOM_FADE_MS` 220 ms, `ROOM_SELF_LIGHT` 0.45, the
  rooms' 16 × 14 m size, the bay at (1152, 600).
- `assumption:` Venice's stage, screen and arcade stand on the seam street at Venice's own spots' x (Venice's park is Venice's code).
- `assumption:` the façades are not solid (as C3's), the clubhouse's body included.
- `assumption:` a room returns you beside its door (never inside a room on load), and a save inside saves that spot.
- `assumption:` `/create/scene` and `/create/music` do not exist, so no card offers them; Deep Crates offers Groove Academy ("Your
  songs in Groove Academy").
- `assumption:` the clubhouse's card offers `/squads` and `/team`, each page showing its own members only (§2 kids' rules).
- `scripts/city-budget-tests.ts`: C3's checks unchanged; added the arts' far-mesh CONTROL and cap, the close-only ring checks and
  "a room is one mesh with no texture". `SHIPPED_DOORS` reads `city.arts` too.
- The probe seam (`window.__CITY__`, dev or loopback agent runs only) also lists the open room's rings and names the room.

**What is left.** The switches at 1 once the Soundcheck frame is inside the row (above); "Back to the city" on the arts' pages
(C3's chip knows the services' pages only; the games already come back by their end screen); the owner's walk on a real phone.
## dunk-card, 2026-12-16 (the contest's preload card past its cap; trydunk-bytes' finding; no knob)

**The bug.** On a device slower than the preload's cap (`PRELOAD_CAP_MS`, 20 s), the cap lifted the hold and cleared "Getting the
contest ready", then the preload's later steps, still loading, wrote their progress again (50 → 65 → 70 → 100 %) and nothing cleared
it a second time. The card sat at 100 % for the rest of the night, through the cut, on every dunk page (`/play/dunk` and `/try`).

**The fix** (`DunkMode.preloadContestSet`, one flag): once the hold has lifted, at the end of the work or at the cap, `progress()` writes
nothing. The preload keeps loading and its result still lands (his body, the onlookers, the finalists, the shaders); only the card
stays gone, as RUNUP-STALL-3 meant ("the card goes with the hold"). Inside the cap nothing changes: 0, 15, 20, 50, 65, 70, 100 % and
gone, as before. The cap, the card's look and every timing are unchanged.

**The guard** (`lib/babylon/modes/dunkPreloadCardCap.test.ts`, no browser): it runs `preloadContestSet`'s own source (transpiled, each
step it awaits stubbed) on a fake clock. Onlookers settling at 24 s: before the fix the writes after the clear were 0.5, 0.65, 0.7, 1
(the test failed); after, none, and every step still finished. A preload inside the cap: the same eight writes as before.

**Measured** (production builds, `/try`, the FDB-4 rig: SwiftShader, 393×852 DPR 3, 9/1.5 Mbps at 150 ms, 4× CPU; one run each; the
card's % read once a probe tick, about a second, for 75 ticks after `fel:dunk1-in`):

| Build | The preload | The card after the mark |
| Before (`a79426c5`, trydunk-bytes) | in after 49.5 s | 0 → 20 %, cleared by the cap (tick 9), back at 50 % (tick 10), **100 % from tick 31 to the end** |
| After (`lane/dunk-card`) | in after 44.5 s | 0 → 50 %, cleared by the cap (tick 10), **gone to the end** |

Evidence (`/tmp/claude-0/s/588657014458/scratchpad/dunkcard/`): `evidence-card-before-after.jpg` (+5 / +30 / +60 / +75 s; before, the
card over the cut screen at 100 %; after, none), `measure-{before,after}.log`, `card-{before,after}.json`, `shots-{before,after}/`.

Flags:
- No tuned number changed: `PRELOAD_CAP_MS` stays 20000; the card, its steps and the hold are as they were.
- No knob: a card stuck at 100 % is a bug, not a feel, and nothing changes on a device inside the cap. `assumption:` the lane rule
  "every behaviour change behind a new knob" is for feel changes; a knob here would only make the stuck card selectable.
- Shared file: `lib/babylon/modes/DunkMode.ts` (+1 line, one guard in `preloadContestSet`).


## city-c5, 2026-12-16 (WORLD-LOCATIONS-SPEC phase 5 "sports grounds and the fighting quarter"; owner 2026-12-07 pick 1 "World first, menus stay"; group "City · sports")

**What you can do with the switches on** (`/play/city` only; every menu still opens every page and game directly: the city is
never a step in front):
- **Twenty-one places with a lit door or stand and a gold ring.** Venice's ten V4 spots stand on the seam street out of Venice's
  park (Venice's park and `VeniceHubMode.ts` are untouched), each a board on two posts under a little roof with its sport's prop
  (the skate ramp, Beach Bowl's goalposts, the Nets' net, the Beach Pitch's goal, the Ring's ropes, the Weight Pen's rack, the
  Paddle Courts' low net, the Start Line's banner, the Sandlot's backstop, the Break's boards). Floodlight Hill's five (Triumph
  Arena, Floodlight Stadium, Hilltop Ballpark, the Clay Courts, the Hall of Banners), Cedar Steps' five (Cedar Dojo, the Ring Hall,
  the Neon Cage, the Tournament Yard, Canopy Court) and the Commons' Pitch-and-Putt take the slots their dark arches had (no arch
  moved): a gate with a sign band and a floodlight mast, a door with banners, the dojo's roof and lanterns, a torii, a court's
  header with its paint and net, the first tee's flag.
- **Walk into the gold ring** and the card (city-c4a's card, reused) names the place, says one line, and offers the place's
  EXISTING games and pages, one tap each. A query is added only where the mode already reads it: a place look (`?place=beach-bowl`,
  `beach-pitch`, `beach-dash`, `sandlot`, `clay`, `grass`, `dome-night`, `night-meet`, `night-dome`), a combat arena
  (`?arena=dojo`, `cage`) or a court location (`?location=canopy`). No mode file changed. **Each fight keeps its own page's gate**
  (the body fight's 18+ birth-date check, the duel's sign-in; Triumph Arena's page serves a teen its practice Arena): the card says
  so and the page decides. The Physics Arena (C2's own door on Floodlight Hill) is frozen and not touched.
- **Story gates** (the spec's `unlock`): C2's rule. With `world.lifeOn` on, Floodlight Hill's places (Chapter 3) and Cedar Steps'
  and the Pitch-and-Putt (Chapter 1) are drawn dark until their chapter and say so; the door still opens. Venice's ten are core:
  never drained. With `world.lifeOn` off (it ships off) every door is lit.
- **Go inside** (`city.sportsRooms`): Triumph Arena, the Hall of Banners, Cedar Dojo, the Ring Hall and the Neon Cage have a room
  from city-c4a's shared kit (the arena's court and seats, the banners and trophy shelves, the dojo's mat and scroll, the ring and
  its seats, the cage floor under neon). Same fade, desk card and "Step outside" as the arts rooms.
- **The map** draws each sports place as a dot.

**How it is drawn, and the far-mesh cap.** The far city's ONE mesh is at its shared cap (4,492 of 4,500 triangles over C1 with
every phase-4 switch on; the cap is never raised). So the eleven non-Venice doors are drawn there as their dark arch's own four
boxes, recoloured (a gate wider, a torii red): **the far mesh is exactly the same size with the sports on (15,050 = 15,050)**,
tested. Everything else — Venice's ten stands and props, every extra — is ONE small mesh of its own (`citySportsView.ts`:
vertex colour, no texture, no file), built only from the places on the near pieces (the phone's 5 × 5, C3's near-only rule per
piece) and hidden in Venice's park on a phone (the quiet rule): 742 triangles at its busiest on a phone, 824 on desktop, none
far from a sports place (guarded in `scripts/city-budget-tests.ts` at the measurement + 5 %). Not solid. **One sports ring shows
at a time**: the nearest within 12 m (`SPORTS_RING_SHOW_M`); your own from its way back.

**Knobs** (new, group "City · sports"):

| Knob | Ships | 0 = |
|---|---|---|
| `city.sports` | **0** (see the phone numbers: the row is already over at one place with it off) | today's city exactly: the eleven city places are dark arches, Venice's ten nothing (tested) |
| `city.sportsRooms` | **0** (needs `city.sports`) | the doors work, no "Go inside" |

**Phone numbers** (`scripts/probes/city-c5/perf.sh` on :3907, the mobileBudget profile through the esbuild page built from
`scripts/probes/city-c4a/entry.mjs`: 390 × 844 upright and 844 × 390 sideways, DPR 3, mobile tier, 4× CPU, SwiftShader, SEED 7,
6 game seconds). Each cell: the typical frame, then the worst frame, as draws / active meshes. Before = `city.sports` 0 (today's
city, with city-c4a and city-c4b merged); after = `{"city.sports":1,"city.sportsRooms":1}`. A `spot=` arrival stands you beside
the door whatever the switch, so before and after stand on the same spot. Texture 87.8 MB (85.2 at the control), 1 body,
0 particles, 0 page errors in every run. The `city` row: 76 / 56 / 88 MB / 2 / 0.

| Where | Before: upright · sideways | After: upright · sideways |
|---|---|---|
| Where Venice puts you (control, in the park) | 54 / 31 · 62 / 42 (worst 62 / 41 · 67 / 50) | — (phone quiet rule: nothing drawn in the park) |
| Beside the Bowl (seam street, west end) | 58 / 37 · 64 / 48 (worst 67 / 44 · 70 / 52) | 58 / 37 · 64 / 48 (worst 68 / 45 · 70 / 54) |
| Beside the Ring (seam street, middle) | 58 / 35 · 68 / 53 (worst 71 / 45 · 75 / 54) | 58 / 35 · 69 / 54 (worst 72 / 47 · **76 / 56**) |
| Beside the Start Line (seam street, east end) | 49 / 26 · 71 / 55 (worst 72 / 48 · **77 / 56**) | 50 / 27 · 72 / 56 (worst 74 / 50 · **78 / 58**) |
| Cedar Steps' stop | 40 / 17 · 41 / 18 (worst 47 / 19 · 49 / 20) | 41 / 18 · 42 / 19 (worst 48 / 20 · 50 / 21) |
| Floodlight Hill's stop | 38 / 15 · 39 / 16 (worst 41 / 17 · 46 / 22) | 39 / 16 · 40 / 17 (worst 42 / 18 · 47 / 23) |
| Beside the Pitch-and-Putt (the Commons) | 41 / 18 · 42 / 21 (worst 47 / 19 · 47 / 22) | 42 / 19 · 43 / 22 (worst 48 / 21 · 48 / 24) |
| Inside Triumph Arena's room | — | 35 / 12 · 39 / 16 (worst 40 / 16 · 40 / 17) |
| Inside Cedar Dojo's room | — | 35 / 12 upright (worst 40 / 16); its sideways run was cut by the hold's time limit |

**Why both ship 0.** The rule was "ship 1 only if measured inside". **Today's city, with the sports off, is already over the row
sideways at the seam street's east end** (77 / 56 against 76 / 56: Venice is drawn from there, `VENICE_SHOW_M`, city-shell's
tuned number — city-c4a's Soundcheck finding, on the seam street). The sports add +1 draw and +1 active mesh typical (their near
mesh), +1–2 at worst (and their one ring), so the middle of the seam street sits exactly on the row (76 / 56) and the east end
goes to 78 / 58. Everywhere else they are far inside. Once the seam street's frame is inside the row (a feel call on city-shell's
number), turning them on is one constant each.

**What is left.** The switches at 1 once the seam street's frame is inside the row; walking the rooms on a real phone; the
art plan's indoor-arena court location (art phase 6's); the Physics Arena stays C2's door only.

## city-c6, 2026-12-16 (WORLD-LOCATIONS-SPEC phase 6 "wheels and edges", §2.3 the racing routes; group "City · edges")

**What you can do with the switches on** (`/play/city` only; every menu still opens every mode directly: the city is never a
step in front):
- **Five doors** on the slots their dark arches had (no arch moved): the Harbor Circuit, Pit Row Garage and the Freight Yard in
  Harborline, the Airfield in Skyfield, the Cable Car in Highpine. Walk into the gold ring and the card (C4a's arts card, the same
  machinery) opens the mode one tap each: the Harbor Circuit "Velocity Kart, Harbor Run"; the garage Velocity Kart ("Pick your kart
  on the start screen"); the Freight Yard Free Run on the Freight Terminal Grid; the Airfield Aero Aces and three of its circuits;
  the Cable Car Gate Crasher on three venues and Stomp. A guest signs in first and lands on the same link (`cityNavigationHref`);
  the end screen brings you back beside the door.
- **A start grid for every racing route in the city** (§2.3), named `[PLACEHOLDER]`: the Stadium Grid (Stadium Oval), the Rooftop
  Grid (Rooftop Circuit, Neon Rooftop Run), the Mountain Road (Alpine Descent, Summit Climb, the Hydro-Dam), the Orbit Grid (Orbit
  Station), the Plaza Line (Venice Lines at the City Plaza), the Warehouse Line (Venice Lines at the Warehouse). A chequered line,
  six painted slots and a gantry with five lights and a name board, on open ground of its own district. Its card opens that
  circuit, track or venue directly.
- **`?circuit=`** (Velocity Kart and Aero Aces, `RaceCourse.readCourse`): additive. Read only when `?map=` and `?course=` are
  absent, before the remembered pick, so a grid opens its circuit; the start screen still lets you change it (it writes `?map=`,
  which wins). No param = exactly as before (`RaceCourse.circuit.test.ts`). Free Run's `?place=` and the boards' `?venue=` already
  existed; the cards use them.
- **Story gates** (C2's rule): everything in an edge district waits on Chapter 3. With `world.lifeOn` on (it ships off) those
  doors and grids are drawn dark and the card says so; they still open. The Stadium, Rooftop and Plaza grids have no gate.
- **Go inside** (`city.edgesRooms`): Pit Row Garage (your kart on its lift, the tyre racks, the parts counter) and the Cable Car's
  cabin, from the shared interior kit.
- **The map** draws each door and grid as a dot.

**How it is built.** `lib/adventure/city/cityEdgesLinks.ts` (the cards), `cityEdges.ts` (where each stands, the drawing, the rooms),
`cityEdgesView.ts` (the near mesh and rings). **The far mesh does not grow**: it is at 4,492 of its 4,500-triangle cap with every
C4 switch on, so each door is its dark arch's own four boxes re-coloured (net 0; `scripts/city-budget-tests.ts` checks it, and with
c5's sports and the edges both on). Everything else (the places' extras: the circuit's mini grid and sign, the garage's slats and
parked kart, the freight crane beam, barrier and light mast, the Airfield's windsock and plane, the Cable Car's roof, cable and
cabin; every start grid) is ONE near-only mesh of its own, vertex colour, no texture: built only from the walk-ups on the near pieces
(nothing far from them, so no draw), hidden in Venice's park on a phone. Busiest 546 triangles on a phone, 604 on desktop (capped at
+5 %). Not solid. **One ring at a time**: the nearest edges ring within 12 m. A grid is placed by searching outward from its card's
anchor for open ground of its own district, clear of every solid, its ring 8.5 m from every other ring of the city (c5's included)
and 6 m from every stop.

**Knobs** (new, group "City · edges"):

| Knob | Ships | 0 = |
|---|---|---|
| `city.edges` | **1** (measured inside the `city` row at every spot it draws) | today's city exactly: the five are dark arches, no grid (tested) |
| `city.edgesRooms` | **1** (needs `city.edges`; both rooms 42 / 17 at worst) | the doors work, no "Go inside" |
| `city.edgesHighpine` | **0** (Highpine is over with the edges off: below) | the Cable Car stays a dark arch, no Mountain Road grid |

**Phone numbers** (`scripts/probes/city-c6/perf.sh` on :3913, the esbuild page from `scripts/probes/city-c4a/entry.mjs`: 390 × 844
upright and 844 × 390 sideways, DPR 3, mobile tier, 4× CPU, SwiftShader, SEED 7, 6 game seconds; arriving at the spot by `?spot=`).
Worst frame, draws / active meshes. Row `city` = 76 / 56. Before = `city.edges` 0; after = every edges switch on (Highpine's too).
Texture 87.8 MB, 1 body, 0 particles, 0 page errors in every run.

| Where | Before: upright · sideways | After: upright · sideways |
|---|---|---|
| The Harbor Circuit (with the garage and freight gate) | 40 / 17 · 42 / 17 | 42 / 19 · 43 / 19 |
| The Airfield | 41 / 19 · 42 / 22 | 42 / 19 · 43 / 23 |
| The Warehouse Line | 44 / 22 · 46 / 27 | 45 / 23 · 47 / 28 |
| The Orbit Grid | 42 / 19 · 46 / 26 | 44 / 21 · 48 / 28 |
| The Stadium Grid | 40 / 15 · 44 / 19 | 41 / 17 · 46 / 21 |
| The Rooftop Grid (Soundcheck) | 47 / 23 · 47 / 27 | 47 / 23 · 48 / 29 |
| The Plaza Line (the square) | 40 / 17 · 45 / 24 | 42 / 17 · 47 / 26 |
| **The Cable Car (Highpine)** | 70 / 54 · **72 / 62** | 71 / 55 · **73 / 63** |
| **The Mountain Road (Highpine)** | 70 / 54 · **71 / 59** | 70 / 54 · **71 / 59** |
| Inside Pit Row Garage | — | 40 / 16 · 40 / 17 |
| Inside the Cable Car | — | 42 / 16 · 42 / 17 |

**Why Highpine waits.** Highpine is inside `VENICE_SHOW_M` (320 m from Venice's park; city-shell's tuned number, not changed here),
so Venice's whole scene is drawn on the frames facing it, and **today's city with the edges off already reads over the row
sideways there** (62 and 59 active meshes against 56). The edges add at most 1 / 1. Rather than ship nothing, the two Highpine
walk-ups sit behind their own switch, `city.edgesHighpine` (0): with it off nothing of this lane is drawn in Highpine (the Cable Car
is its dark arch, as today), and everywhere the edges are drawn the after is inside. city-cull's Venice cull is the fix that brings
Highpine inside; then `city.edgesHighpine` is one constant in `lib/adventure/city/cityUi.ts`. No budget raised;
`mobileBudget.json` untouched; row `venice_hub` untouched (nothing of this lane is drawn in Venice's park).

**Flags and assumptions.**
- No tuned feel number changed (the racing modes' speeds, handling, AI and timing untouched). New layout sizes ([TUNE]):
  `EDGES_RING_SHOW_M` 12 m, `GRID_HALF` 5.5 m, the grid search's radii (0–38 m), the garage room 16 × 14 m, the cabin 10 × 10 m.
- `?circuit=` is new and additive; `?map=` and `?course=` already pre-picked a course and still win over it.
- `assumption:` the grids' names are `[PLACEHOLDER]`; a grid in an edge district shares its district's Chapter 3 gate.
- `assumption:` the Boardwalk Loop's grid is left to a Venice lane (Venice's park is Venice's code); Beach Sprint and Venice Park
  are c5's cards; routes whose place is not in the city (the coast, the canyon, the reef...) get no grid.
- `assumption:` the Hangar (`sf.hangar`) is phase 11 and stays a dark arch.
- `cityDoors.test.ts` and `cityServices.test.ts` compare `cityDoorsOn()` with the shipped switches; they now carry the edges'
  switches at their shipped values (still an exact comparison, not relaxed).

**What is left.** `city.edgesHighpine` at 1 once Highpine's frame is inside the row (city-cull); "Back to the city" chips on the
racing pages (the end screen already comes back); the owner's walk on a real phone.

## city-cull, 2026-12-16 (city-c4a's, city-c4b's and city-c5's finding: the `city` phone row read over on the frames facing Venice; group "City · shell")

**What was wrong.** Venice streams into the city as ONE scene inside `VENICE_SHOW_M` (320 m) of its park (CityMode; city-shell's
tuned number, unchanged). Soundcheck Row's west end, the Nexus campus, the Commons, Highpine and the seam street are all inside it, so
on a frame facing west the whole of Venice was drawn: four 78 k-vertex hoops, the court paint, the gold rings, the pier, the kit, the
watchers. That took a sideways phone frame over the `city` row (76 draws / 56 active meshes): 77 / 56 at the Soundcheck stop, 68–69 /
57–58 beside Groove Academy, 72 / 60 beside the campus (c4a, c4b), 77 / 56 at the seam street's east end (c5), 72 / 62 at the Cable
Car and 71 / 59 at the Mountain Road (c6), each with its lane's switches off. `scripts/city-budget-tests.ts`
held the design only, and the browser rigs measured where a pad walked, not the frames facing Venice.

**What it does now** (`lib/adventure/city/cityVeniceCull.ts`, wired by three short commented lines in `CityMode.ts`; never in Venice's
park, never in `/play/venice`):
- **`city.veniceCull` (ships 1): piece by piece, from the camera.** A piece of Venice whose nearest point is past `VENICE_HIDE_M`
  (360 m, the shell's own number) from the camera goes to the layer no camera draws (the thin-LOD batches' hidden layer, as
  lane/adv-phone's far hub; no setEnabled, so the phone's cached shadow map is not re-baked); it comes back 8 m inside. Through
  Venice's haze a piece that far keeps ~2 % of its colour, so the picture is the same. Palms (their thin batches own their layer) and
  the city's own rings are never touched. It re-reads every 10 frames, or at once after a 4 m move.
- **`city.veniceBatch` (ships 1): one shape, one mesh.** From Commons, Highpine and the seam street every piece is inside 360 m, and
  the frames facing Venice still read 60 / 61 active meshes. Venice draws its four hoops (one scan, four clones), its gold ring (a
  master and its instances) and its court paint (a master and three instances) as separate meshes. From the city each set is drawn
  as ONE mesh with a thin copy per member: the same geometry, material, place, winding (a mirrored glTF scan gets a mirrored twin),
  shadows received and layer; the members go to the hidden layer, a copy past 360 m is dropped as its piece would be. The city's own
  rings stay instances of Venice's ring master (it draws them while it is itself on the hidden layer). In the park the members are
  themselves again and the twins are not drawn.

**The same picture** (frozen clock, the phone's own backing, `scripts/probes/city-cull/shots.mjs`: the cull on, on again as the
control, everything it hid put back with the twins off as the before, and all of Venice hidden as the probe's own control; build `394ebe7d`):

| Frame (landscape unless said) | Venice in the picture (all of it hidden: % of pixels changed) | After vs before | On vs on again (control) | Draws / meshes after, before |
|---|---|---|---|---|
| Seam street west end (60, -20), facing Venice, yaw -88 | 26 % | **0 pixels** | 0 | 63 / 40, 65 / 48 |
| Same, yaw -129 | 25 % | **0 pixels** | 0 | 62 / 39, 65 / 50 |
| Seam street east end (`ven.bikepath`), portrait, yaw -101 | 9 % | **0 pixels** | 0 | 65 / 42, 66 / 49 |
| The Commons' stop, yaw -136 | 0.5 % | **0 pixels** | 0 | 68 / 47, 68 / 50 |
| Soundcheck's stop, yaw -82 | 0.04 % | 74 pixels of 2.96 M (13 by more than 8 of 255) | 0 | 61 / 43, 73 / 64 |

The one difference: at Soundcheck a 3 × 4-point speck at the horizon, ~360 m off in the haze (a sliver of a Venice piece past the
hide distance), is not drawn. Everything nearer, the sets included, is pixel for pixel the same: the twins draw what the members drew.
Evidence: `/tmp/claude-0/s/588657014458/scratchpad/city-cull/evidence/` (`<frame>.jpg`: before | after | difference ×16 | no Venice;
`soundcheck-landscape-y-84-zoom.jpg`, the speck; `diffs.json`).

**Measured** (`scripts/probes/city-cull/look.mjs` via `sweep.sh`: the c4a/c4b phone rig — esbuild page from `../city-c4a/entry.mjs`,
390 × 844 and 844 × 390, DPR 3, mobile tier, RASTER 4, SEED 7, virtual clock — standing at the place and turning the camera a full
circle with the right stick; the worst frame of the turn, any heading). Draws / active meshes against the row's 76 / 56:
| Place | Before, portrait | Before, landscape | After, portrait | After, landscape | After, arts + rooms + Nexus on, portrait | ... landscape |
|---|---|---|---|---|---|---|
| `at=soundcheck` | **71 / 57** (over) | **72 / 64** (over) | 60 / 38 | 61 / 44 | 60 / 38 | 61 / 44 |
| `spot=sr.studio` | **72 / 57** (over) | **72 / 60** (over) | 62 / 39 | 63 / 42 | 63 / 41 | 63 / 45 |
| `spot=nx.campus` | **72 / 57** (over) | **72 / 60** (over) | 61 / 38 | 62 / 43 | 62 / 40 | 62 / 46 |
| `at=commons` | **72 / 58** (over) | **72 / 59** (over) | 70 / 47 | 70 / 48 | 70 / 48 | 70 / 49 |
| `at=highpine` | 70 / 54 | **71 / 60** (over) | 67 / 44 | 69 / 49 | 67 / 44 | 69 / 50 |
| `at=cedar` | — | — | — | — | 59 / 35 | 59 / 41 |
| `spot=com.courts` | — | — | — | — | 62 / 40 | 63 / 43 |
| `spot=com.blossom` | — | — | — | — | 66 / 43 | 67 / 47 |
| `spot=com.trail` | — | — | — | — | 66 / 44 | 67 / 48 |
| `spot=nx.classroom` | — | — | — | — | 68 / 45 | 69 / 49 |
| `spot=nx.launchpad` | — | — | — | — | 67 / 44 | 68 / 47 |
| `spot=nx.jamstage` | — | — | — | — | 68 / 45 | 69 / 47 |
| `spot=ven.stage` | — | — | — | — | 65 / 42 | 67 / 44 |
| `spot=ven.arcade` | — | — | — | — | 67 / 44 | 68 / 45 |
| `spot=com.lawn` | — | — | — | — | 69 / 46 | 70 / 47 |
| `spot=sr.records` | — | — | — | — | 61 / 38 | 62 / 44 |
| `spot=ven.bikepath` | **72 / 57** (over) | **72 / 57** (over) | 69 / 46 | 69 / 46 | 69 / 46 | 69 / 46 |
| `spot=hp.lift` | 70 / 54 | **72 / 63** (over) | 67 / 44 | 70 / 52 | 67 / 44 | 70 / 52 |
| `spot=grid.highpine` | 71 / 56 | **72 / 61** (over) | 69 / 46 | 70 / 50 | 69 / 46 | 70 / 50 |

Before = `city.veniceCull` 0 (the city as `lane/finish-release` ships it, every other switch at its default); after = both new switches
at 1 (as shipped here); the last two columns also turn on `city.arts`, `city.artsRooms` and `city.nexus`. The rows were measured on
`04d2d962` (this lane with city-c6 merged); the places without a before (Cedar to the records shop) on `394ebe7d` (with city-c5 merged,
before c6): the eight places run on both builds read the same to the unit. This rig turns the camera through every heading, so its
before differs from the c4a / c4b / c5 / c6 rigs' (which walk a path): both read over the row at every place of the findings.

Controls in the record: the sets off with the cull on read over at the Commons (72 / 59, 72 / 60) and Highpine's stop (71 / 61
landscape): the cull alone does not hold the places ~180 m from Venice. Measured, not held by the guard (other lanes' switches, ship 0):
city-c5's sports on at `ven.bikepath` 70 / 47, 71 / 48; city-c6's edges and Highpine edges on at `hp.lift` 69 / 46, 71 / 54 and at
`grid.highpine` 70 / 48, 71 / 52 — all inside the row.

**The switches when on** (asked: `city.arts`, `city.artsRooms`, `city.nexus`; none was flipped, they ship 0):
at the same places, the worst frame of a full turn, all three on minus shipped: Soundcheck's stop +0 / +0, beside Groove Academy
+0–1 draws / +2–3 active meshes, beside the Nexus campus +0–1 / +2–3, the Commons +0 / +1, Highpine +0 / +0–1, the seam street's east
end +0 / +0, the Cable Car +0 / +0, the Mountain Road +0 / +0. With all three on, the worst frame anywhere in the record is 70 / 52
(the Cable Car, landscape), 6 draws and 4 active meshes inside the row.

**The guard** (`scripts/city-budget-tests.ts`, the "FRAMES FACING VENICE" block): the shell's 360 / 320 unchanged; both switches
ship 1 and are wired; the haze leaves at most 2.1 % at the hide distance (control: more than twice that at the show distance); the
pure rules (hysteresis, what the cull may take, what a set may take and what splits a set); THE MODEL — how many of Venice's courts a
camera within 12 m of you draws, with its control (all four at Soundcheck without the cull); THE RECORD
(`scripts/probes/city-cull/record.jsonl`): the finding's places (Soundcheck's stop, Groove Academy's studio, the Nexus campus, the
seam street's east end `spot=ven.bikepath`) and, on every city piece Venice is drawn from, the place the model says draws most of
it — both ways up, every switch on, a full turn with no page error, inside the row; and two CONTROLS the rig must see over the row:
the cull off at Soundcheck, and the sets off (cull on) at the Commons. A new place nearer Venice changes the model's pick and the
record must be re-run (`PORT=3909 /home/user/wt/gate-run.sh 900 scripts/probes/city-cull/sweep.sh <site> <places>`).

**Knobs** (new, group "City · shell"):

| Knob | Ships | 0 = |
|---|---|---|
| `city.veniceCull` | 1 | all of Venice while it is streamed in (before) |
| `city.veniceBatch` | 1 | Venice's meshes as Venice builds them (needs the cull: it rides its look) |

Flags:
- No tuned number changed: `VENICE_HIDE_M` 360 and `VENICE_SHOW_M` 320 are as city-shell tuned them; no budget row moved.
- New numbers (this lane): `VENICE_CULL_HYST_M` 8 m (at 352 m the haze leaves 2.4 %), `VENICE_CULL_EVERY` 10 frames,
  `VENICE_CULL_MOVE_M` 4 m, the guard's `CAM_REACH_M` 12 m.
- `assumption:` the first time the hoops' twin is drawn the phone compiles one more shader variant (the hoop material with
  instances); the rings' and the courts' twins reuse their masters' instanced variant. Measured nothing; it is once a session.
- The speck at Soundcheck (above) is the one pixel change measured; the owner's eye is the judge of whether it shows.
## city-c7, 2026-12-16 (WORLD-LOCATIONS-SPEC phase 7 "drained → restored, and Stormside", §2.6, §3.3, §5.6; owner card 2026-12-08 pick 3; group "City · restore")

**Two switches, not one.** The brief named one knob, `city.restore`, and also said that with it at 0 or `world.lifeOn` at 0 the city
must look exactly as today. Stormside's six façades change today's city whatever the life switch says, so they sit on their own
switch, `city.stormside`; `city.restore` is the two states and "play relights it", and draws nothing while `world.lifeOn` is 0.

**What `city.restore` does** (with `world.lifeOn` on, or `?city.life=<0..1>` for one load):
- **Every story place has two states** (§2.6; `lib/adventure/city/cityRestoreLinks.ts` `STORY_PLACES`, held in step with
  `docs/world-locations.json` by `cityRestore.test.ts`): drained until its flag is set, restored after. A place's life is
  env-restore's own rule, `lifeFromFlags` on its flags (never forked; a story never started is today's look). With `city.restore`
  0 the rule is exactly C2's and C4a's (and C5's, C6's): `world.lifeOn` and the flag.
- **Play relights it** (owner pick 3): finishing a game entered from a story place's door relights that place — the end screen's
  way back (`cityReturn.consumeCityReturnHref`) marks it. A place with no game (the Corner Store, the Fence) is relit by opening
  one of its pages from its door. The marks are the city's own save on this device (`localStorage` `fel.city.relit`, named
  `city.r.<placeId>` as §5.6 names them): no server write, no Adventure-save write, no table.
- **The grey grade is per place**: env-restore's mount through the seam it left for this phase (`HubExtension.life`), given a
  level and a weight by where you stand: full inside a drained place, fading to nothing `DRAIN_FADE_M` (18 m) past it, and lifted
  within `CORE_CLEAR_M` + `CORE_FADE_M` (6 + 8 m) of any core place's ring (the square, the gates, the Map Stone, home, every
  real-service door: never drained). The city's lamp heads dim with it; Venice's people are never thinned (Venice is core) unless
  `world.coreByStory` is on. Nothing is added on a phone for the grey: it is uniforms, and a drained Stormside place draws fewer
  pieces than its restored one.
- **The square's fountain** (its stone is core and never changes): dry until Chapter 1 is done, then it runs as light (a glowing
  basin and a column of light, one small emissive mesh, drawn only while the square's piece is near). The far mesh changes only
  the water's colour (the same triangles).
- **The card** of a drained door still opens every game (pick 3) and adds "Play here and its lights come back."

**What `city.stormside` does**: Stormside's six story places round the Stormside stop (§3.3) — the First Court, the School Yard
and the Block Court on four cleared lowrise lots, the Corner Store and the Stoop on the street faces of two blocks that stay, the
Fence in the gap of the Block Court's west fence. Each has a gold ring (the nearest within 24 m only) and C4a's arts card, its
games and pages one tap each; the Corner Store has a room from the shared interior kit (three aisles, the counter with your list
and today's drill). Chapter 2 is not built: the First Court offers the 1v1 it has today, nothing of the chapter; its beat flags
`ch02.b04`, `ch02.b09`, `ch02.b10` are the spec's proposed names, read and never written, so Stormside restores by play only.
**Near only**: the far mesh (at its shared cap, C1 + 4,492 of 4,500) holds none of it and gets smaller (−280 triangles: their
arches and cleared blocks leave it); the six are one vertex-colour mesh of 1,550 triangles at most (`cityRestoreView`), built
from the places on the near pieces only. Your Place and the Bus Stop keep their arches; no other arch moves.

**Knobs** (new, group "City · restore"):

| Knob | Ships | 0 = |
|---|---|---|
| `city.restore` | **1** (measured inside the row; with `world.lifeOn` 0, shipped, nothing is drawn differently) | C2's and C4a's rule only: no relit marks, the fountain as C1 drew it |
| `city.stormside` | ~~0~~ **1** since lane/city-finish, 2026-12-17: the owner's call on card c-storm ("Stormside on"), re-measured on the phone row there ("city-finish" below). Was 0: measured inside the row, but it changes today's city with `world.lifeOn` 0 | their dark arches (tested) |

`?city.life=0` (or `1`) previews every story place drained (or restored) for one load, whatever the switches and the save.

**Phone numbers** (`scripts/probes/city-c7/perf.sh` on :3915, the mobileBudget profile through the esbuild page built from
`scripts/probes/city-c7/entry.mjs`: 390 × 844 upright and 844 × 390 sideways, DPR 3, mobile tier, 4× CPU, SwiftShader, SEED 7,
6 game seconds). Each cell: the typical frame, then the worst, as draws / active meshes. Before = both switches 0; on =
`{"city.stormside":1,"city.restore":1}` (what shipping both at 1 looks like with `world.lifeOn` 0); drained and restored = on with
`?city.life=0` and `?city.life=1` (the life mounted, as `world.lifeOn` would). A `spot=` arrival stands you beside the place
whatever the switch. Texture 87.8 MB, 1 body, 0 particles, 0 page errors in every run. The `city` row: 76 / 56 / 88 MB / 2 / 0.
Measured on the tree with city-c5 merged, before city-c6's merge.

| Where | Before: upright · sideways | On | Drained | Restored |
|---|---|---|---|---|
| Stormside's stop | 39/16 (41/18) · 40/17 (43/19) | 40/17 (43/19) · 41/19 (44/20) | the same as on | — |
| Beside the First Court | 40/16 (45/19) · 41/19 (47/19) | 41/17 (46/21) · 42/20 (48/21) | the same as on | the same as on |
| Beside the Block Court | 40/19 (44/21) · 43/22 (46/23) | — | 41/20 (47/23) · 44/24 (47/25) | the same as drained |
| The square (the fountain) | 39/16 (40/18) · 43/23 (46/28) | the same as before | the same as before (dry) | 39/16 (41/18) · 43/24 (47/29) (light) |
| Inside the Corner Store | — | — | — | 36/13 (42/16) · 38/15 (42/17) |

Every frame is far inside the row. The places add +1 draw and +1–2 active meshes (their near mesh and their one ring); the light
fountain +1 active mesh near the square; the grey adds nothing measurable. Other over-row frames in today's city (Soundcheck Row,
the seam street's east end: Venice is drawn from there) are pre-existing and are lane/city-cull's.

**What is left.** ~~`city.stormside` at 1 (the owner's call)~~ done: on since card c-storm, 2026-12-17 (lane/city-finish); an in-world "relit in Chapter N" sign (the card says it instead: a
sign is an addition on a phone for the grey state, and the sign atlas is nearly full); the drained places' people and music
(phase 8's); Block Court rain; Chapter 2's beats setting `ch02.bNN`; moving the relit marks into the Adventure save if the owner
wants them synced (a server write, not done).


## city-c8, 2026-12-16 (WORLD-LOCATIONS-SPEC phase 8 "Life I: people", WITHOUT the channel on the city's screens; owner pick 2026-12-16 "game-life"; group "City · life")

**What you can do with the switch on** (`/play/city` only; every menu still opens every page and game directly: the city is
never a step in front):
- **People with day routines.** By the time of day (morning 5–11, midday 11–16, evening 16–21, night; `?daypart=evening`
  previews one), the shipped crowd stands and sits at the Commons Courts' bleacher and sideline, Blossom Park's bench and court
  side, and round the fountain in the square. The court rivals (Cass, Ty, Pilot, Zo, Stack) warm up at the courts and wait for
  next; Uncle June keeps his bench; the MCs and Scoop drift between their places. On a desktop or TV a **pickup run** plays on the
  Commons Courts' court A (Venice's court-life shooter and rebounder, the shipped NPC hooper and ball) and the bleacher cheers a
  make. No new art: the crowd's baked bodies and the NPC hooper only.
- **The court doors' cards say who is here** (in plain words), show **this week's poster** (the Signature Challenge from the
  existing `GET /api/signature`: the twist, the target and the top score, never a name off the leaderboard) and, at the Commons
  Courts, **your trophy case** (the end screen's own records on this device, with a verified adult's account bests through the
  existing `GET /api/bests`). A poster board and a trophy case stand by the court doors (near-only mesh).
- **The Legends Wall** (on the seam street out of Venice's park): four framed cards, the king of each of Venice's four courts'
  games; **the Walk of Fame**: six brass plates in the street; **the Voice Booth Wall** (Crossroads) and **the Radio Tower**
  (Soundcheck Row, a mast with its red light; drained until Chapter 2 under `world.lifeOn`, or by city-c7's one-load `?city.life=` preview; its door still opens); **the
  Made-Game Portals** (the Commons). Each frame opens the card page, `/card/<slug>`. The Legends Wall also offers each court's
  game ("Beat the best"; a guest signs in first, as at a door).
- **The rules the walls keep.** CARD-SAFE-1: a frame shows only a **published card of a verified adult** (`canPublishCard`, the
  public card's own check, on the server); never a card of an under-18 account or of an unknown age. SPEC-THE-MIC: a voice card
  shows only when **signed** (none is signed today, so both voice walls say so honestly; no take is ever played by the city).
  The portals light only for a curated, approved published game with its maker's card: **none is approved yet**
  (`CITY_PORTALS` is empty), so the portals stand dark and the card says so.
- **Left out on purpose (the channel):** The Set, the Green Room, the Jumbotron, the Diner TVs and Your TV stay dark arches or
  unlit fixtures. No video surface, no `/live`, no stream, no episode storage.

**How it is drawn.** The far city's ONE mesh is at its shared cap (4,492 of 4,500 over C1); the three city places stand on their
dark arches' own four boxes, recoloured, so **the far mesh is the same size with the life on** (tested: the life adds 0 triangles).
Venice's two, the near parts of all five (the frames, the plates, the booth's mic, the tower's mast and light, the two side
portals) and the court fixtures are ONE small near-only mesh (`cityLifeView.ts`: vertex colour, no texture, no file): 424
triangles at its busiest on a phone, 554 on desktop, none far from them (guarded at the measurement + 5 %). A card repaints a
frame with its accent (the same triangles). One life ring at a time (the nearest within 12 m). Not solid. The people: the shipped
crowd (one per stand on a desktop), mounted within reach (desktop 150 m, a phone 60 m) and let go 30 m past it; **a phone draws at most 3 people a
stand, one body, at most 6 in all (the nearest whole stands, drawn as ONE crowd: one mesh), and never the pickup run**; `city.lifePhonePeople` 0 gives a phone
the places and walls but no people. In Venice's park a phone draws none of it (the quiet rule).

**The data.** `GET /api/city/life` (new, read-only): the display fields (slug, name, accent, mode, top score, PRQ) of the cards
the walls may show; it stores nothing (no view count, no row), no cache, rate limited; asked once per visit and only while the
switch is on (0 = nothing is fetched). The posters and trophies read existing endpoints only.

**Knobs** (new, group "City · life"):

| Knob | Ships | 0 = |
|---|---|---|
| `city.lifeNpcs` | **1** (measured inside the `city` row at every spot it draws, both ways up: below) | today's city exactly: the five places are dark arches (Venice's two are not there), no people, no poster, no fetch (tested) |
| `city.lifePhonePeople` | **1** (needs `city.lifeNpcs`) | a phone gets the places, posters and walls but no people |

The id is `city.lifeNpcs`, not the brief's `city.life.npcs`: the catalogue takes one dot (knobs.test.ts), and the test was not
relaxed.

**Phone numbers.** Two rigs on the esbuild page from `scripts/probes/city-c4a/entry.mjs` (390 × 844 upright and 844 × 390
sideways, DPR 3, mobile tier, 4× CPU, SwiftShader), on `lane/city-c8` with city-cull (`aa985710`) and city-c7 (`2b169b18`) merged,
arriving at each spot by `?spot=` / `?at=` at the busiest hour (`&daypart=evening`). Before = `city.lifeNpcs` 0, after = 1.
(1) city-cull's turning rig (`scripts/probes/city-cull/look.mjs`, the camera a full turn, 14 game seconds, every heading's worst
frame; draws / active meshes against the row's **76 / 56**):

| Where | Before: upright · sideways | After: upright · sideways |
|---|---|---|
| The Commons Courts (bleacher, sideline, poster, trophy case; the people) | 62 / 40 · 63 / 43 | 63 / 41 · 65 / 45 |
| The square (the fountain's two groups) | 41 / 24 · 41 / 32 | 41 / 24 · 43 / 32 |
| Blossom Park Court (the bench, the court side, its poster) | 66 / 43 · 67 / 47 | 67 / 44 · 69 / 48 |
| The Commons' stop | 70 / 47 · 70 / 48 | 71 / 48 · 71 / 49 |
| The Legends Wall (the seam street) | 67 / 44 · 67 / 44 | 68 / 45 · 69 / 46 |
| The Walk of Fame (the seam street's east end) | — | 70 / 47 · 70 / 47 |
| The Radio Tower (Soundcheck Row) | — | 60 / 36 · 62 / 39 |
| The Voice Booth Wall (Crossroads) | — | 43 / 30 · 43 / 33 |
| The Made-Game Portals (the Commons) | — | 64 / 43 · 65 / 45 |

(2) the c8 rig (`scripts/probes/city-c8/perf.sh`, standing at the Commons Courts 20 game seconds so the people are in the frames):
**texture 87.84 MB with the people and without** (row 88), 1 skinned body (row 2), 0 particles, 0 page errors.

**The texture finding (fixed here, flagged).** The first measurement read **88.18 MB** with the people (87.84 without): each crowd
block's `Mesh.clone` deep-copies its body's baked-animation manager, and that copy's `RawTexture.clone` allocates a fresh float
texture (92 × 484, ~0.17 MB) and then swaps it for the shared one, so the fresh one stays on the GPU with nothing to free it.
The life's crowds now clone their blocks with the manager detached (`crowdStands.ts` option `shareVat`, opt-in: no other crowd
changes; `cityLifeCrowd.test.ts` with a CONTROL), and a phone draws its few stands as ONE crowd (one block, one draw). Every other
crowd still pays it: **Venice's phone watchers hold 4 such copies (~0.7 MB) in the `city` and `venice_hub` rows today**, and a
desktop crowd one per block; passing `shareVat: true` there is one line each (their lanes' call, not done here).

The seam street's east end and Soundcheck Row read inside the row now (city-cull's Venice cull); Highpine is not a life spot.
Nothing of this lane is in the far mesh; no budget raised; `mobileBudget.json` untouched; nothing of it is drawn in Venice's park
on a phone (row `venice_hub` untouched).

**Flags and assumptions.**
- No tuned feel number changed. New layout and cap numbers ([TUNE]): `PHONE_PER_STAND` 3, `PHONE_MAX_PEOPLE` 6, `PHONE_NEAR_M`
  60 m, `DESKTOP_NEAR_M` 150 m, `PICKUP_NEAR_M` 90 m, `LET_GO_M` 30 m, the life ring 12 m, the day parts' hours, the stands' places.
- `assumption:` the court rivals warm up at the Commons Courts (the spec names them as the city's regulars, not where).
- `assumption:` Venice's two (the Legends Wall, the Walk of Fame) stand on the seam street out of the park, as c4a's and c5's
  Venice places do; Venice's park is untouched.
- `assumption:` the Radio Tower and the Voice Booth Wall are cards on their places (no room), though the spec lists an interior:
  no audio is ever played by the city, and no take is shown unless signed.
- `assumption:` the posters show the challenge's twist, target and top score, never a name off the leaderboard (a poster is
  public; names stay on the leaderboard page).
- `assumption:` `CITY_PORTALS` is empty: no made game is curated and approved yet, so the portals stand dark with their card.
- `GET /api/city/life` is new and public by design (read-only, `lib/api/routeContract.test.ts` PUBLIC_BY_DESIGN entry).


## city-c9, 2026-12-17 (WORLD-LOCATIONS-SPEC phase 9 "Life II: time, routines, weather, vehicles"; group "City · life II")

**What you can do with the switches on** (`/play/city` only; every menu still opens every page and game directly: the city is
never a step in front):
- **The city clock** (`city.lifeTime`). Your own clock lights the day through env-weather's time-of-day looks (never forked):
  morning (6:30–9:30), today's signed-off light exactly from 11:30 to 16:00, golden hour (18), dusk (20) and night (21:30–4:30:
  dusk with a darker, cooler sky on top), eased between. The sun never moves (env-bake's maps and a phone's cached shadow stay
  valid): it is a tint over the bake, as env-weather's own hours are. `?hour=21.5` or city-c8's `?daypart=night` previews one.
  The place line gains a clock chip; tapping it opens **"Today in the city"**: the day part's loops (the drill at the Drill
  Court in the morning, lunch at the Market Hall, the evening run at the Commons Courts, a show at the Bandshell at night...),
  each a fast travel to its stop. Nothing is timed against you, nothing runs out.
- **Daily routines.** City-c8's regulars also stand at the routines' places by the day part (`routine.<place>` stands beside each
  open door's ring, never on it), with city-c8's caps never raised: a phone 3 a stand and 6 in all, as ONE crowd.
- **The weather** (`city.weather` 0 clear · 1 overcast · 2 rain · 3 storm · 4 changing; `?weather=storm` for one load).
  Env-weather mounted for the city as Venice's world (the city is Venice grown round: its dome, its rain sheet, the wet ground)
  with the city's own pick instead of `env.weatherVenice`. Its phone rule is kept: `env.rainFx` ships 1, so a phone gets the
  sky, the light and the wet ground (material writes, no draw) and never the rain sheet. **The drained Block Court rains on its
  own** (the "rain that never stops" city-c7 left): full rain within 30 m of its middle, none past 75 m, only while Stormside is
  built and the court drained. It mounts whenever that is true, whatever `city.weather` is.
- **The bike and the board** (`city.vehicles`, decision 9). A rack beside every Lantern Line stop outside Venice's park (12):
  "Take a bike" on its card; the bike rides at **18 m/s on the streets and the seam street** (twice the run's 9), 6 m/s off them.
  **The board** ("Ride your board" chip, every player has one: no item, no price) rolls at **lib/board's skate pace, 13 m/s**,
  on flat ground outside only. **No driving among people:** within 10 m of a stand with people and on the square a ride goes at
  a walk (3.2 m/s); inside a room and in Venice's park you step off. Cosmetic physics only: it is the player's own movement with
  a ride's top speed (movement's new optional `rideTopOf`, like a mount's pace), so the solids, slopes, turning and skid are the
  run's. The rider takes the clip library's seated bike pose or the board's ride pose. No kart, no car (the taxi stays fast travel).
- **Three small places** (`city.lifeSpots`). **The Photo Booth** beside Evolution Hall: "Your week's share card"
  (`/profile/week`, its own share sheet) and "Your card" (`/profile/edit`); it never posts for you. **The Mailbox** at Your
  Place: your squads (`GET /api/groups`, signed in, read-only) and your party's state (the party client already on the page);
  it writes and sends nothing. **The Laundromat** (Stormside, across from the Corner Store; only while `city.stormside` is on):
  opens the Closet; its TV is dark (the channel left out, owner 2026-12-16).

**How it is drawn.** The racks and the three places are ONE small near-only mesh (`cityRideView.ts`, vertex colour, no texture,
no file): 360 triangles at its busiest on a phone, 780 on a desktop (guarded at the measurement + 5 %); none of it is a far arch,
so **the far mesh is untouched** (it is at its shared cap). Their rings are `venice_ring` instances, the nearest within 10 m only.
The ridden bike (130 triangles) or board (50) is one mesh under the rider. The light and weather are uniform writes.

**Knobs** (new, group "City · life II"):

| Knob | Ships | 0 = |
|---|---|---|
| `city.lifeTime` | **0**: measured inside the row, but the day's looks are first cuts for the owner's eye (night reads very dark on a phone, below) | today's light; no routines; no clock chip |
| `city.weather` | **0** (a pick, not a measurement: env-weather's own picks ship 0 too) | clear (the Block Court still rains while drained and built) |
| `city.vehicles` | **1** (measured inside the `city` row at every spot, both ways up, riding the board) | no racks, no rides, the run as today |
| `city.lifeSpots` | **1** (measured inside the row at each place, both ways up) | no Photo Booth, Mailbox or Laundromat |

**Phone numbers.** City-cull's turning rig (`scripts/probes/city-cull/look.mjs` via `scripts/probes/city-c9/sweep.sh`, the
camera a full turn, every heading's worst frame) on this lane's esbuild page (`scripts/probes/city-c9/entry.mjs`: city-c4a's
entry plus `?ride=board`), 390 × 844 and 844 × 390, DPR 3, mobile tier, SwiftShader. **Every held city switch on** (the
`city-flip` state: nexus, arts, artsRooms, sports, sportsRooms, edgesHighpine, stormside) in both columns. Before = this lane's
four knobs 0; after = all four 1 with `city.weather` 3 (storm) and riding the board. Draws / active meshes against the row's
**76 / 56**:

| Where | Before (evening): upright · sideways | After, evening + storm: upright · sideways | After, night + storm | After, midday clear |
|---|---|---|---|---|
| The Commons' stop | 72 / 50 · 72 / 51 | 75 / 54 · **75 / 55** | 75 / 54 · 75 / 55 | 74 / 53 · 74 / 54 |
| The square (Crossroads) | 41 / 24 · 43 / 27 | 42 / 26 · 44 / 29 | — | — |
| Soundcheck Row | 61 / 39 · 63 / 46 | 63 / 42 · 65 / 49 | — | — |
| Highpine | 68 / 45 · 70 / 51 | 71 / 48 · 72 / 54 | 71 / 48 · 72 / 54 | — |
| The Commons Courts | 64 / 42 · 66 / 46 | 66 / 44 · 68 / 48 | 66 / 44 · 67 / 47 | 66 / 44 · 68 / 48 |
| The Photo Booth | — | 42 / 25 · — | — | 42 / 25 · 43 / 30 |
| The Mailbox (Your Place) | — | 58 / 36 · 58 / 38 | — | — |
| The Laundromat | — | 53 / 30 · 53 / 35 | — | — |

What the after adds at the Commons (the active-mesh lists, sideways): the racks' near mesh (+1 draw), the board (+1), a rack's
ring instance (+1 mesh, no draw) and, at the Commons only, the routines' phone crowd (the Bandshell's and the trail's regulars
within 60 m: +1, one crowd, the caps kept). **The Commons' stop is the tightest place: 75 / 55, one draw and one mesh inside the
row.** `scripts/probes/city-c9/perf.sh` (city-c8's rig, 20 game seconds, the Commons' stop and the Mailbox, after): **texture
87.84 MB** (row 88, the same as city-c8's), **1 skinned body** (row 2), **0 particles**, 0 page errors. Nothing of this lane is
in the far mesh; no budget raised; `mobileBudget.json` untouched; in Venice's park a phone draws none of it (the quiet rule, and
no rack and no ride there). Evidence frames: the lane's scratch `city-c9/evidence/` (each run's worst-draws frame).

**Flags and assumptions.**
- No tuned feel number changed. **RIG-ADJACENT:** movement gains an optional `rideTopOf` (`MovementSystemOptions`, passed through
  `AdventureHost` and `VeniceHubMode`); absent = every mode tick-for-tick identical (`rideTop.test.ts`). New first-cut numbers
  ([TUNE]): the bike 18 m/s (2 × run), 6 m/s off the street, a walk 3.2 m/s within 10 m of people; the board is lib/board's 13.
  Note the run itself builds to 14 m/s at its top flow tier, so the board is a little slower than a fully built run.
- Env-weather gains an optional `place` spec (`lib/envWeather/mount.ts`); absent = every world as before (tested).
- `assumption:` night is dusk plus `NIGHT_OVER_DUSK` (sun ×0.55, hemi ×0.72, exposure −6); on a phone it reads very dark
  (the evidence frames). Tune before flipping `city.lifeTime`.
- `assumption:` every player carries a board (no inventory item exists; adding one would be a store change).
- `assumption:` the Closet has no kit tab or deep link (its tabs are local state), so the Laundromat opens `/closet`.
- `assumption:` "notices" are the party's own notice line; no stored invite inbox exists, so the Mailbox reads squads and the party.
- `assumption:` the Photo Booth's "card pose" is the card editor (`/profile/edit`); no pose capture was built.
- `assumption:` the Laundromat needs both `city.lifeSpots` and `city.stormside` (it follows Stormside, shipped 0).
- `assumption:` racks leave out Venice's stop (in its park you go on foot); the Venice stop is the only one without a rack.

## city-flip, 2026-12-16 (turn on the city places held at 0 only for the phone row, now that city-cull fixed Venice's draw cost; groups "City · arts", "City · sports", "City · edges", "City · cards and Nexus")

**What changed.** Knob defaults only (and their constants in `lib/adventure/city/cityUi.ts`); no view, door, page or limit changed:

| Knob | Was | Ships | Why |
|---|---|---|---|
| `city.arts` | 0 | **1** | inside the `city` row at every place it adds, both ways up |
| `city.artsRooms` | 0 | **1** | its nine rooms 35 / 12 |
| `city.sports` | 0 | **1** | inside the row at every place it adds |
| `city.sportsRooms` | 0 | **1** | its five rooms 35 / 12 |
| `city.edgesHighpine` | 0 | **1** | the Cable Car and the Mountain Road inside the row (71 / 54 and 71 / 52 at worst) |
| `city.nexus` | 0 | **0** (unchanged) | its frames fit the row (70 / 49 at worst), but see below |

**Why the Nexus stays 0.** Not a frame: `scripts/city-budget-tests.ts` caps what the doors, arches and façades add to the far city
mesh at 4500 triangles over C1, and checks it drawn drained (`world.lifeOn` on, Chapter 2 not done: the Lantern Gym's boards). With
the arts and the Nexus both on that case is **4532** (32 over); with the arts alone 4472, with the Nexus alone 4422, undrained with
both 4492. `world.lifeOn` ships 0, so a player never sees the drained case today, but the cap is a limit and limits are not raised
here. The arts were kept over the Nexus because they are more of the city (fourteen places and nine rooms against nine doors).
Turning the Nexus on needs one of: the owner accepts 32 triangles over the cap in the drained city, a lane trims 32 triangles from
the far mesh's façades (C1's mesh, cityView), or `world.lifeOn` is retired.

**How it was measured** (city-cull's method, unchanged: `scripts/probes/city-cull/sweep.sh` → `look.mjs` on the production esbuild
page `ENTRY=../city-c4a/entry.mjs`, 390 × 844 and 844 × 390, DPR 3, mobile tier, RASTER 4, SEED 7, the virtual clock; standing at
the place and turning the camera a full circle with the right stick, 25 headings; the worst frame of the turn; CHECK=1 against the
row). Every switch on together, the Nexus too (a superset of what ships), at every door the five switches add (its way back, where a
`spot=` arrival stands), inside every room behind one, at the stop nearest each, and at city-cull's model places. Then the exact
shipped set (the Nexus off) at the worst places, with the JPGs. Builds: `aa985710` (+ this lane's guard) and, after merging
city-c7, `016b71a6`; the 22 place-orientations run on both read the same to the unit.

Draws / active meshes, every switch on, against the row's 76 / 56 (88 MB; the switches add no texture: their views, façades and
rooms are vertex colour, one mesh each, and the guard holds that):

| Place (where a `spot=` arrival stands, or the stop) | Portrait | Landscape | Build |
|---|---|---|---|
| `at=soundcheck` | 60 / 38 | 62 / 45 | 016b71a6 |
| `spot=sr.studio` | 63 / 41 | 64 / 45 | 016b71a6 |
| `spot=sr.cypher` | 62 / 39 | 63 / 47 | aa985710 |
| `spot=sr.theatre` | 55 / 33 | 56 / 39 | aa985710 |
| `spot=sr.cinema` | 58 / 36 | 58 / 43 | aa985710 |
| `spot=sr.records` | 62 / 39 | 64 / 45 | 016b71a6 |
| `spot=sr.maker` | 63 / 42 | 66 / 46 | aa985710 |
| `spot=sr.chair` | 59 / 38 | 59 / 44 | aa985710 |
| `spot=sr.rooftop` | 60 / 38 | 60 / 44 | aa985710 |
| `at=commons` | 71 / 49 | 71 / 50 | 016b71a6 |
| `spot=com.lawn` | 70 / 47 | 71 / 48 | 016b71a6 |
| `spot=com.bandshell` | 71 / 48 | 71 / 49 | aa985710 |
| `spot=com.clubhouse` | 71 / 48 | 71 / 49 | aa985710 |
| `spot=com.green` | 70 / 48 | 70 / 51 | aa985710 |
| `spot=ven.stage` | 66 / 43 | 68 / 46 | aa985710 |
| `spot=ven.screen` | 68 / 45 | 69 / 48 | aa985710 |
| `spot=ven.arcade` | 69 / 46 | 69 / 47 | aa985710 |
| `spot=ven.skate` | 65 / 42 | 67 / 44 | 016b71a6 |
| `spot=ven.bowl` | 65 / 42 | 67 / 44 | aa985710 |
| `spot=ven.nets` | 64 / 41 | 67 / 44 | aa985710 |
| `spot=ven.pitch` | 64 / 41 | 67 / 45 | aa985710 |
| `spot=ven.ring` | 67 / 44 | 68 / 46 | aa985710 |
| `spot=ven.weights` | 69 / 46 | 69 / 48 | 016b71a6 |
| `spot=ven.paddle` | 67 / 44 | 68 / 46 | aa985710 |
| `spot=ven.bikepath` | 70 / 47 | 71 / 48 | 016b71a6 |
| `spot=ven.sandlot` | 70 / 47 | 70 / 48 | aa985710 |
| `spot=ven.break` | 69 / 46 | 69 / 48 | aa985710 |
| `at=venice` | 60 / 40 | 66 / 50 | aa985710 |
| `spot=nx.campus` | 62 / 40 | 63 / 46 | 016b71a6 |
| `spot=nx.classroom` | 68 / 45 | 70 / 49 | 016b71a6 |
| `spot=nx.helpdesk` | 69 / 46 | 69 / 49 | aa985710 |
| `spot=nx.jamstage` | 69 / 46 | 70 / 48 | 016b71a6 |
| `at=highpine` | 68 / 45 | 70 / 51 | 016b71a6 |
| `spot=hp.lift` | 69 / 46 | 71 / 54 | 016b71a6 |
| `spot=grid.highpine` | 70 / 48 | 71 / 52 | 016b71a6 |
| `at=cedar` | 60 / 36 | 60 / 42 | 016b71a6 |
| `spot=cs.dojo` | 57 / 34 | 58 / 40 | aa985710 |
| `spot=cs.ringhall` | 51 / 28 | 52 / 34 | aa985710 |
| `spot=cs.cage` | 41 / 21 | 41 / 25 | aa985710 |
| `spot=cs.yard` | 41 / 20 | 41 / 24 | aa985710 |
| `spot=cs.canopy` | 66 / 43 | 68 / 46 | 016b71a6 |
| `at=floodlight` | 42 / 19 | 42 / 24 | 016b71a6 |
| `spot=fh.arena` | 42 / 22 | 42 / 26 | 016b71a6 |
| `spot=fh.banners` | 42 / 20 | 42 / 23 | 016b71a6 |
| `spot=fh.stadium` | 42 / 23 | 42 / 26 | 016b71a6 |
| `spot=fh.ballpark` | 42 / 23 | 42 / 26 | 016b71a6 |
| `spot=com.courts` | 63 / 41 | 64 / 44 | 016b71a6 |
| `spot=com.blossom` | 67 / 44 | 68 / 48 | 016b71a6 |
| `spot=com.trail` | 66 / 44 | 68 / 48 | 016b71a6 |
| `spot=nx.buildfloor` | 52 / 31 | 53 / 35 | 016b71a6 |
| `spot=nx.ideawall` | 42 / 21 | 42 / 23 | 016b71a6 |
| `spot=nx.library` | 40 / 19 | 41 / 23 | 016b71a6 |
| `spot=nx.launchpad` | 68 / 45 | 69 / 48 | 016b71a6 |
| `spot=nx.arcade` | 52 / 31 | 53 / 36 | 016b71a6 |
| `spot=fh.clay` | 42 / 20 | 42 / 23 | 016b71a6 |
| inside each of the 16 rooms (`spot=<id>&room=<id>`: sr.studio, hb.garage, ven.arcade, com.clubhouse, sr.cypher, sr.theatre, sr.cinema, sr.records, sr.maker, sr.chair, fh.arena, fh.banners, cs.dojo, cs.ringhall, cs.cage, hp.lift) | 35 / 12 | 35 / 12 | both |

Worst anywhere: **71 / 54** (the Cable Car `spot=hp.lift`, landscape) — 5 draws and 2 active meshes inside the row. Nothing over.

**With city-c8's life on as well** (it merged while this lane measured: `city.lifeNpcs` and `city.lifePhonePeople` ship 1). Re-run
on the build with city-c8 merged (`3652c5d6`), every switch here as shipped (the Nexus off) and the life on, at the busiest hour
(`&daypart=evening`), at every place within reach of the life's people and walls (the Commons, Venice's stop and the seam street,
Soundcheck Row and the Nexus campus' street) and at city-c8's own four places; 78 rows in the record. The far places (Cedar Steps,
Floodlight Hill, Highpine) and the rooms draw none of it (a phone mounts the people within 60 m; the city is not drawn in a room):

| Place | Portrait | Landscape |
|---|---|---|
| `at=commons` | 72 / 50 | 72 / 51 |
| `spot=com.courts` | 64 / 42 | 66 / 46 |
| `spot=com.blossom` | 68 / 45 | 70 / 49 |
| `spot=com.trail` | 67 / 45 | 69 / 48 |
| `spot=com.lawn` | 71 / 48 | 72 / 49 |
| `spot=com.bandshell` | 72 / 49 | 72 / 50 |
| `spot=com.clubhouse` | 72 / 49 | 72 / 50 |
| `spot=com.green` | 71 / 49 | 71 / 50 |
| `at=venice` | 60 / 40 | 66 / 50 |
| `spot=ven.stage` | 66 / 43 | 68 / 46 |
| `spot=ven.screen` | 69 / 46 | 70 / 50 |
| `spot=ven.arcade` | 69 / 46 | 70 / 48 |
| `spot=ven.skate` | 65 / 42 | 67 / 44 |
| `spot=ven.bowl` | 65 / 42 | 67 / 44 |
| `spot=ven.nets` | 64 / 41 | 67 / 44 |
| `spot=ven.pitch` | 64 / 41 | 67 / 45 |
| `spot=ven.ring` | 67 / 44 | 68 / 46 |
| `spot=ven.weights` | 69 / 46 | 70 / 49 |
| `spot=ven.paddle` | 67 / 44 | 68 / 46 |
| `spot=ven.bikepath` | 71 / 48 | 72 / 50 |
| `spot=ven.sandlot` | 71 / 48 | 71 / 49 |
| `spot=ven.break` | 70 / 47 | 70 / 50 |
| `at=soundcheck` | 61 / 39 | 63 / 46 |
| `spot=sr.studio` | 62 / 39 | 64 / 43 |
| `spot=sr.cypher` | 63 / 40 | 64 / 47 |
| `spot=sr.theatre` | 55 / 32 | 57 / 37 |
| `spot=sr.cinema` | 59 / 37 | 59 / 43 |
| `spot=sr.records` | 63 / 40 | 65 / 46 |
| `spot=sr.maker` | 64 / 43 | 67 / 47 |
| `spot=sr.chair` | 60 / 39 | 60 / 44 |
| `spot=sr.rooftop` | 61 / 39 | 61 / 43 |
| `spot=nx.campus` | 61 / 38 | 63 / 43 |
| `spot=nx.classroom` | 67 / 44 | 70 / 47 |
| `spot=nx.launchpad` | 69 / 46 | 70 / 49 |
| `spot=nx.jamstage` | 70 / 47 | 71 / 49 |
| `spot=ven.legends` | 69 / 46 | 70 / 49 |
| `spot=ven.walkoffame` | 71 / 48 | 71 / 49 |
| `spot=com.portals` | 65 / 44 | 65 / 46 |
| `spot=sr.radio` | 60 / 36 | 63 / 39 |

Worst with the life on: **72 / 51** (the Commons' stop, the bandshell, the clubhouse, the lawn, the seam street's east end) — 4 draws
and 5 active meshes inside the row; the life adds +0–1 draws and +0–2 active meshes to this lane's frames. Nothing over.

**Texture** (city-c8's rig, `scripts/probes/city-c8/perf.sh` — _perf-sweep, 20 game seconds standing, the people in the frames —
with every switch here as shipped and the life on, evening): **87.84 MB** at the Commons Courts, the Legends Wall and the Commons'
stop, both ways up, against the row's 88: to the byte what city-c8 measured without this lane's switches. The switches add no texture.

**Before → after** (before = `lane/finish-release` as shipped, every switch here 0; after = what ships now; the same rig, the same
place, a full turn):

| Place | Before, portrait | Before, landscape | After, portrait | After, landscape |
|---|---|---|---|---|
| `at=commons` | 70 / 47 | 70 / 48 | 71 / 49 | 71 / 50 |
| `spot=com.bandshell` | 69 / 46 | 69 / 46 | 71 / 48 | 71 / 49 |
| `spot=ven.bikepath` (the seam street's east end) | 69 / 46 | 69 / 46 | 70 / 47 | 71 / 48 |
| `spot=hp.lift` (the Cable Car) | 67 / 44 | 70 / 52 | 69 / 46 | 71 / 54 |
| `spot=grid.highpine` (the Mountain Road) | 69 / 46 | 70 / 50 | 70 / 48 | 71 / 52 |
| `at=soundcheck` (city-cull's "after") | 60 / 38 | 61 / 44 | 60 / 38 | 62 / 45 |
| `spot=sr.studio` (city-cull's "after") | 62 / 39 | 63 / 42 | 63 / 41 | 64 / 45 |

The exact shipped set (the Nexus off), with the pictures: the Commons' stop 71 / 50, the Cable Car 71 / 54, the Mountain Road
71 / 52 (landscape), the bandshell 71 / 48 (portrait), the seam street's east end 71 / 48, the Pitch-and-Putt 70 / 49, Venice's stop
66 / 50 (landscape) — the same as with the Nexus on, to the unit, except the Pitch-and-Putt (70 / 51 with it). Evidence:
`/tmp/claude-0/s/588657014458/scratchpad/city-flip/evidence/` (`<place>-<orientation>.jpg`: the worst-draws frame of the turn).

**The guard** (`scripts/city-budget-tests.ts`):
- THE RECORD now holds what ships: a row that turns on a switch shipped 0 is printed, not held (city-cull's arts and Nexus excepted,
  as before); "every switch on" is the arts, the Nexus and every switch that ships 1. 164 + 9 + 78 rows appended to
  `scripts/probes/city-cull/record.jsonl` (every switch on; the exact shipped set; with city-c8's life on).
- New: every door each shipped city-flip switch adds, every room behind one and the stop nearest each (58 places, from the door
  modules, so a new place fails the guard until it is measured) must be in the record, both ways up, every switch on, a full turn,
  inside the row. Controls run here: a place's rows removed → it fails ("not recorded"); a row edited over → it fails.
- City-cull's model also picks among the sports' and the edges' doors now (they ship).
- C5's and C6's far-mesh controls ("the doors are in the far mesh: with the arches off it grows by them", "add no triangle") compared
  against a base that already held them once they shipped; the base now turns phase 5 and 6 off explicitly. Not relaxed: the same
  assertions, on the base they were written for.

Flags:
- No tuned number changed; no budget row or guard cap moved. The knob defaults above are the change (0 → 1), each measured.
- `cityDoors.test` / `cityServices.test`: the `cityDoorsOn()` lists now name the shipped switches exactly (arts, sports, edgesHighpine
  on; the Nexus off) — an expected change because the switches ship, not a relaxed test.
- `assumption:` turning a switch on only adds draws, so every-switch-on rows (a superset) bound each switch alone and the shipped set;
  the exact shipped set was run at the worst places as the check.
- `assumption:` 88 MB holds by construction (no switch here adds a texture; guarded); measured 87.84 MB with the life on (above).
- `assumption:` the guard's city-flip list is held by the every-switch-on rows, which predate city-c8; the life-on rows are held as
  "inside the row" but not required per place (a place's life-on row is not demanded by the guard). city-c8's own guard holds its places.
- Every room reads 35 / 12: a room is one mesh from the shared kit and the city is not drawn inside.

## city-c10, 2026-12-17 (WORLD-LOCATIONS-SPEC phase 10 "Together"; group "City · together")

One switch, **`city.presence`, ships 0** (`lib/adventure/city/cityPresence.ts` `CITY_PRESENCE`). It waits on the owner: the
netd in production does not speak the new messages yet (redeploy steps: `server/netd/README.md`, "city1, made1"), and nothing
here has been tried on two real phones. With it at 0 nothing new is reachable: no frame is sent, no mesh is made, no line is shown.
With it at 1 against an old netd the city stays solo and says nothing (measured below).

**What you can do with the switch on** (`/play/city` only, and only with your party: no strangers, no public room; every menu
still opens every page and game directly):
- **Your party in the city.** Party members who are in the city see each other walk, run, bike and ride a board there, with a
  name chip over each. Your place goes over the party's own socket (at most 10 a second while you move, one a second at rest);
  netd clamps it to the city, rate-limits it and relays it only to your party members who are in the city too, never to anyone
  you blocked or who blocked you. Nothing is recorded. Your colours go with it only on an adult ticket: a teen is drawn in the
  default colours, and a teen gets no voice and no typed text here either (netd's party rules, unchanged).
- **Pickup runs from the bench.** At a party court's door, "At the bench: Ana and Ben." names party members within 12 m of it.
  The host's **Play with your party** then seats those at the bench first, through the existing Start together (the 5 s
  countdown, Cancel, anyone who declines stays). With nobody at the bench it is the usual Start together.
- **Watch a friend's real game.** A party court's door says "Ana is playing now." while a party member is in that court's game
  (the party's own "Playing ..." line), and offers **Watch**: netd hands out a receive-only seat (`w…`), the same watcher seat
  the countdown card's Watch already uses. Back to the city returns you to that door.
- **Made games.** At the Made-Game Portals, "Ana is playing <game> now." names party members in that made game's party room.
  Join and Watch wait for a made game's page to read a seat (`MADE_NET_SEAT`, false): until then the line reads "Joining and
  watching made games online opens soon. Practice only: no session, no pay." Only approved games are portals (city-c8's list,
  empty today). The Pick-up Lobby and the jam showcases stay "opening soon"; `/studio` stays held.

**How it is drawn.** Friends are ONE vertex-coloured mesh (`cityPresenceView.ts`: 11 boxes a figure, 110 triangles, no texture,
no file, no skeleton), posed on the CPU, at most **3 on a phone** and **5 on a desktop**, nearest first. On a phone they count
inside city-c8's people caps: every friend drawn takes one of the 6 people, so a phone never draws more than 6 bodies in all
(c8's 3 a stand and 6 in all are not raised). Inside a room nothing is drawn and your place is not sent; in Venice's park a
phone draws no friend (the quiet rule).

**Phone rows (production rig, the `city` row 76 draws / 56 active meshes; a full camera turn; switches on:** the Nexus, Stormside,
the clock, storm weather, the vehicles and the errands, evening, riding the board; after = `city.presence` 1 and three friends
round you, `&fake=3`)**:**

| Place | Before, portrait | Before, landscape | After, portrait | After, landscape |
|---|---|---|---|---|
| `at=commons` | 75 / 54 | 75 / 55 | 76 / 55 | 76 / 56 |
| `spot=com.courts` | 66 / 44 | 68 / 48 | 67 / 45 | 69 / 49 |

Friends cost +1 draw and +1 active mesh, whatever their number. At the Commons Courts the people drawn went 6 → 3 with three
friends (6 bodies in all). Texture unchanged (no texture added). The worst frame, the Commons' stop sideways, sits **on** the row
(76 / 56) with every switch above on, several of which ship 0 (the Nexus, the clock, the weather, the vehicles, the errands);
with what ships today it is lower. Evidence: `/tmp/claude-0/s/588657014458/scratchpad/city-c10/evidence/` (`phone-<before|after>-<place>-<orientation>.jpg`).

**The loopback** (two tabs, one machine, `scripts/probes/city-c10/loopback.mts` inside a `gate-run.sh` hold: a netd built from
this worktree on :3922, the old party netd on :3923): A sees B walk 7 m in front (one figure, 110 triangles, B's chip and colours)
and B sees A; Watch reads nothing before a game and a `pt-…` room with a `w…` seat after A's Start together; B leaves and A draws
none; tab C on the old netd: the party works, presence reads unavailable, nothing is sent, no notice. No page error.

**The owner's two-phone test** (after the netd redeploy and with `city.presence` at 1 in the panel on both):
1. Phone A (an adult account) starts a party at `/party`; phone B (on mobile data, another account) joins by the code.
2. Both open `/play/city`. Walk A towards B: B appears on A's screen with a name chip and the right colours, moving smoothly;
   ride the board and the bike; walk into a room on one phone and check the figure goes on the other.
3. Both walk to the Commons Courts' door. A (the host) sees "At the bench: B." Tap **Play with your party**: the 5 s
   countdown shows on both, Cancel works, and when it runs both land in the same game.
4. B goes back to the city while A plays a party game from another door: B's door for that game says "A is playing now."
   and **Watch** opens the game as a spectator only (B cannot move anyone). Back to the city returns B to that door.
5. With a teen account on one phone: the other sees the teen in default colours; no typed chat, no voice.
6. Block B from A's party card: they stop seeing each other in the city.
7. Anything that feels off (smoothing, the chip size, the 12 m bench, the phone's 3 friends) is a tune note for this lane.

Flags:
- No tuned number changed; no budget row or cap moved. New numbers are new: `RATE.city` 24 burst / 2 s, the city box, 5 cm
  rounding, the 4 s stale time, 100 ms / 1 s / 5 s send rhythm, the 12 m bench, 3 / 5 friends, the 30 min watch window, 6 a made room.
- The exact feature lists pinned in `tests/party-chat/netd-bracket.test.ts`, `netd-party2.test.ts` and `server/netd/test/party.socket.test.ts`
  now end with `city1`, `made1`: the list grew additively; the pins stay exact (not relaxed).
- `assumption:` the city's room is the party itself (decision 22: party only), so presence rides the party socket and reuses its
  members, blocks, ticket age and rate limits instead of a second room kind.
- `assumption:` "playing now" is the party's own activity line (what each member already shares with the party), not a new signal.
- `assumption:` a made game's party room is named by its `StudioModeDef` id and version only; whether a game is approved stays
  the app's call (only city-c8's approved portals are shown).

## lang-pass, 2026-12-17 (the language and brand review, table B as the owner approved it: "take every recommendation")

Two knobs, both at the end of `FEEL_KNOBS`. Both ship ON because the owner chose these changes on 2026-12-17 (B5, B18);
0 / 72 puts back what was there before.

| Knob | Group | Ships | 0 / old value | What it does |
|---|---|---|---|---|
| `hud.actionWords` | Hoops · screen | 1 | 0 = every hint as written (one pad family's button names with a letter key) | The hoops control hints name the device in hand: keys on a keyboard (L SHOOT), the pad's own buttons with a pad (X on one family, SQUARE on the other). Touch is unchanged. Words only; nothing drawn moves. |
| `hoops.heightMinIn` | Hoops · ratings | 70 | 72 = the old 6 ft 0 floor | How far the hoops builder's Shorter button goes (5 ft 10). Every height from 6 ft 0 up plays exactly as before; 5 ft 10 and 5 ft 11 trade height for speed on the same per-inch line, and no rating drops under the 40 floor. |

Flag (tuned number): `HEIGHT_MIN_IN` in `lib/babylon/hoops/ratings.ts` moved 72 → 70 (the server's accepted range). Why 70 and
not lower: below 70 a guard's weakest rating would sit on the 40 floor, so a shorter build would gain speed for free. The
drawn size stays inside the 96–104 percent cosmetic clamp. No phone budget row is touched (words and a builder range only).
## sanctuary-finish, 2026-12-17 (docs/SANCTUARY-PLAN.md slice 5, the Garden run on screen, and slice 7's last two doors; group "Sanctuary")

Three NEW knobs, placed after `sanctuary.trainOn` in `lib/feel-panel/knobs.ts`. Setting any of them to 0 gives back the garden and
the Coast as they were. No shipped feel number changed: the walk, the camera, the care rules and the race's arithmetic are the same.

**The knobs:**
- `sanctuary.exhibitionsOn` **1** (`lib/sanctuary/exhibition.ts`). Your own partner's card offers "Start a garden run"
  (`[PLACEHOLDER]` name).
  - Every creature in the garden runs to its mark on the start line, and a banner counts 3, 2, 1.
  - They run the course in lanes, and the banner shows who leads.
  - Then comes the finish order with times. A win adds one `sanctuary.ribbons` flag, the save's only change.
  - It shipped 0 until it was measured (below). It ships 1 because the race is inside the `sanctuary` row upright and sideways.
- `sanctuary.storyDoorOn` **1** (`lib/sanctuary/door.ts`). The Adventure's chapter end card has "Visit the Sanctuary"
  (`/play/sanctuary?from=story`). The garden's corner link reads "Back to the story".
- `sanctuary.coastDoorOn` **1** (`door.ts`, `coastGate.ts`, `coastGateView.ts`, `CoastGateCard.tsx`).
  - A gate sign by the Coast's Landing at (85, 19). Walk into its 3 m ring and a card opens `/play/sanctuary?from=coast`.
  - The garden's corner link goes back to the Coast.
  - The sign is a label over the page, pinned to the spot by projecting it through the Coast's camera each frame. It draws
    nothing on the canvas.

**New numbers** (all `[TUNE]`; none replaces a tuned one):
- Lane spacing 0.6 m. Runners in the outer lanes squeeze in by at most 0.6 m per metre of course near trunks and rocks.
- Gather cap 8 s; count 3 s; finish hold 1.5 s; the result stays up for 20 s.
- A runner turns at twice the walk's turn rate.

**COURSE changed** (flag). Two bends were added, (13.5, 2) and (2.6, 0), because two legs crossed a tree trunk and the plaza
basket.
- Before: `[[0,-9],[-11,-8],[-18,-11],[-12,5],[6,4],[14,-4],[10,9],[2,8],[0,-9]]`.
- Now: `[[0,-9],[-11,-8],[-18,-11],[-12,5],[6,4],[14,-4],[13.5,2],[10,9],[2,8],[2.6,0],[0,-9]]`, about 104.4 m.
- `race` and `runTime` are unchanged. `raceMarks` repeats their steps, so the screen shows exactly the model's result.

**Measured (lane/sanctuary-finish, 2026-12-17).** These are the rows' own method: `scripts/probes/_perf-sweep.mts` through this
lane's esbuild static pages (`scripts/probes/sanctuary-finish/run.sh`, port 3927). The phone is 390 × 844 and 844 × 390, DPR 3,
SwiftShader, CPU ×4, RASTER 4, SEED 7, `?perf=off`, with `CHECK=1` against `mobileBudget.json`. Each figure is the worst frame;
`p95` is the work p95.

The garden, the fullest garden (`seed=1&met=all`, 24 game s). The race ran from the first second: gather, count and the run.

| | draws | meshes | bodies | GPU tex MB | p95 ms |
|---|---|---|---|---|---|
| upright, race off (control) | 176 | 98 | 1 | 50 | 26.9 |
| upright, race on | 180 | 101 | 1 | 50 | 30.5 |
| upright, race on (repeat) | 180 | 101 | 1 | 50 | 31.1 |
| sideways, race off (control) | 231 | 153 | 1 | 50 | 30.1 |
| sideways, race on | 237 | 158 | 1 | 50 | 32.3 |
| sideways, race on (repeat) | 237 | 158 | 1 | 50 | 33.2 |
| **`sanctuary` row budget** | **279** | **185** | **2** | **60** | |

Every run is inside the row, both ways. The race's cost is the start line (one box, a shadow mover) plus creatures bunched on
the course in view.

**Flag, the plan's p95 bar.** The plan's bar for slice 5 also asks for "phone p95 during a race within the control's noise". The
race adds about 3 to 4 ms of work p95:
- Upright: 26.9 → 30.5 / 31.1 ms.
- Sideways: 30.1 → 32.3 / 33.2 ms.
- Two race runs agree within 1 ms. There was one control run.
- On the Coast, two runs whose content differed only by a label that draws nothing were 7 to 9 ms apart.

So "within the noise" is not proven either way. The knob ships 1 on the coordinator brief's rule (inside the row both ways). If the
owner's eye disagrees, `sanctuary.exhibitionsOn` 0 takes it away.

The Coast at the gate (`drive=85,19`: the player runs from the Landing's arrival into the gate's ring; 12 game s).

| | draws | meshes | bodies | GPU tex MB | p95 ms |
|---|---|---|---|---|---|
| upright, gate on | 136 | 66 | 5 | 84 | 49.0 |
| upright, gate off (control, `coastDoorOn` 0) | 124 | 66 | 5 | 84 | 41.7 |
| sideways, gate on | 185 | 103 | 5 | 84 | 55.4 |
| sideways, gate off (control) | 185 | 103 | 5 | 84 | 46.8 |
| **`coast_zone` row budget** | **164** | **81** | **6** | **76** | |

The gate adds nothing: no mesh, no texture.
- The same walk with the gate off is the same 185 / 103 / 84 MB.
- The 12-draw gap upright is noise: the gate has no mesh to draw.
- **Finding, pre-existing, not this lane's:** walking to the Landing's beach end, the Coast is over its own row sideways, with or
  without the gate: draws 185 > 164, meshes 103 > 81, texture 84 > 76 MB. The row (136 / 67 / 5 / 63, from the 2026-12-08
  measurement) was taken on an earlier Coast or at another spot. No limit was raised, and nothing of the Coast's was changed to
  hide it.

The Coast's static guard (`scripts/coast-zone-budget-tests.ts`) is unchanged and green (19 / 19). A drawn ring and sign
(2 draws) made its worst place 89 > `PLACE_DRAWS` 87, because the Landing's pieces 6,2 and 6,3 already compute 87. That is why the
sign is a label.

**The race on the real page** (`race-rig.mts`, the real `/play/sanctuary` stage, 390 × 844 touch):
- The partner's card offers the run, and the banner counts "Garden run: 3".
- Mid-run (6.3 s) all three runners are in the `race` act, and the banner reads "ZEPHYR leads".
- Finish order: ZEPHYR 22.3 s, Pup 28.8 s, Sprout 43.5 s. This is the model's own `race()` result.
- The save's only changed flag is `sanctuary.ribbons` (0 → 1), and the card reads "1 ribbon". No page error.

Evidence: `/tmp/claude-0/s/588657014458/scratchpad/sanctuary-finish/evidence/`.
## made-mp, 2026-12-17 (WORLD-LOCATIONS-SPEC §4e: made games multiplayer, built dark; group "Nexus · made games")

| Knob | Ships | What 1 does |
|---|---|---|
| `made.testPad` | **0** | The Studio mode card gains **Players** (1 to 6), **Bot match, every seat** (the publish check) and **Play on the test pad** (bots in the empty seats, a local player 2 on I J K L and Enter or a second pad). `/studio` stays held either way. |
| `made.partyRow` | **0** | The party room's shelf gains a row per approved made game (the list is empty today): the TV runs the game, each phone or pad is a seat (up to 4 in one room). |

`MADE_NET_SEAT` (`lib/adventure/city/cityPresence.ts`, a constant, not a knob) is now **true**: the approved made game's page
(`/play/shared/<token>`) reads the netd seat a portal's Join or Watch carries. Those buttons still show only with `city.presence`
(0) on and an approved portal (none), so nothing a player can reach changed.

**What a made game now says** (all optional; every saved game loads unchanged and a one-seat game plays digest-for-digest as
the solo game did, checked on every fixture): how many play (1 to 6; 4 in one room), teams (2 or 3, colours cyan, orange, lime),
where each seat starts, what the host sends (`sync`: players, objects, score, timer), late join, how many may watch (what the
room of 6 leaves). Rules keep their meaning per seat: a seat's hit adds to that seat; a round start or the clock adds to everyone.

**The publish check for a multiplayer game** (`publishGate.ts multiplayerGate`): a seeded bot match (seed 7) with every seat
filled must finish, and every seat must get a shot. Bot matches at 2, 4 and 6 seats pass on the fixtures; a game with nothing to
shoot, an empty `sync`, or rules that end the round before anyone shoots is refused with a plain line.

**Online** (host-authoritative, `lib/net/madeGame.ts`): the host's page runs the rules and sends frames of the `sync` list only
(15 a second, 1 a second after the end) plus the game itself to each seat that arrives (checked by the text screen before use);
everyone else sends only their aim and shot (30 a second while moving). Invites and codes only (the party's made room, city-c10's
`p_made`); no chat; nothing ranked, saved, posted or paid; never recorded.

**The loopback** (`scripts/probes/made-mp/loopback.mts` in one `gate-run.sh` hold: this worktree's netd on :3940, the rig page on
:3939; JSON and JPGs in `/tmp/claude-0/s/588657014458/scratchpad/made-mp/evidence/`):
- Party: A creates, B joins by code, both ask for the made room: one room, A `h…`, B `net1`. A teen knocking asks too: refused
  (`waiting`) until the host lets them in, then `net2`.
- Tabs A (host) and B (`net1`): B gets the game from the host (ready), the host starts at 2 of 3 seats, both shoot their 6 shots;
  A 10, B 25; the end and every score read the same on A, B and the watcher.
- Watch: C (`w…`, the portal's watcher seat) draws the game and sends only hello and keep-alive; D, a second watcher, reads
  "Watching is full for this game." (the fixture allows 1); E (the teen's `net2`, arriving after the start, no late join in this
  game) does not play.
- The wire: the host sent only `made`, `mdef` and keep-alive; the others only `hello`, `input` and keep-alive. With `sync`
  ['score'] the frames carry `s` and the envelope, no `c`, `p` or `o`.
- The host closing its tab mid-round: the other reads "the host left" inside 5 s. After the end, nothing changes (the result stays).
- No page error (one 404: the rig has no favicon).

**Phone rows** (re-measured with the knobs at 1):
- The made game's page draws one 2D canvas: **0 WebGL contexts** (so 0 draws, 0 active meshes, 0 texture MB against any row),
  backing 780×1336 portrait / 1688×560 landscape, a frame every 16.7 ms (p95 16.8) at 4× CPU throttle, 390×844 DPR 3, both ways.
- The `city` row (76 draws / 56 active meshes), city-c10's exact sweep (Commons, evening, storm, the board, three friends, its
  switches on) with `city.presence`, `made.partyRow` and `made.testPad` at 1: portrait 75 / 54 → 76 / 55 (city-c10's after) →
  **76 / 55**; landscape 75 / 55 → 76 / 56 → **76 / 56**. Unchanged by this lane, on the row, no limit raised.

**The owner's two-phone test** (after the netd redeploy city-c10 lists and a first approved made game):
1. Phone A starts a party; phone B joins by code. Both open the made game from its portal (`city.presence` 1): A's Join makes the
   room, B's Join takes `net1`. A sees "2 of N seats taken" and **Start**.
2. Both aim and shoot: the reticles and scores move together on both; the end banner reads the same.
3. A third account taps **Watch**: it sees the game and cannot move anyone.
4. A closes the page mid-round: B reads that the host left.

Flags:
- No tuned number changed; no budget row or cap moved. New numbers: frames 15 / s, end frames 1 / s, hello 1 s, host gone 5 s,
  input 30 / s (rest 0.5 s), the game resent every 3 s until received; aim speed 3.6 m/s on the test pad; gate seed 7;
  players 1 to 6, 4 in one room, 2 to 3 teams, start spots within ±3 m.
- Tests whose expected behaviour changed (not relaxed): `tests/city-presence/together-client.test.ts` (Join null, Watch a link,
  now that `MADE_NET_SEAT` is true; the explicit false case is still null); `modeInterpreter.wiring.test.ts` (the bot's import
  graph now includes `modeMatch.ts`, fenced the same); `touch-table.test.ts` (knows `made-game-play.tsx`, with play rows for its
  keys and a new test that each has one).
- `assumption:` the made game's page is `/play/shared/<token>`'s approved-game branch; the board is a flat 2D view until a 3D
  made-game mode exists; nobody takes over when the host leaves; a late arrival in a game without late join watches (and is
  told when watching is full).

## combat-hud, 2026-12-18 (owner 2026-12-17: health and energy bars; specials, finishers and ultimates; the Higgsfield stinger slot; group "Combat · bars and supers")

The owner, 2026-12-17: *"For the combat we should have health bars/energy bars. There should also be clips from higgsfield to create
special moves and special finishers, ultimate attacks."* Built behind three switches; the moves run in the engine, a clip may only
open an ultimate and shows no person (`docs/CLIPS.md`). The Physics Arena is frozen and untouched.

| Knob | Ships | What 1 does |
|---|---|---|
| `combat.bars2` | **0** (see "Shipped values" below) | One look for every fight's numbers (`components/games/combat-bars.tsx`): health, energy and guard as bars with the figure beside each and a trailing chunk on a hit; the rival's side mirrored and scaled to its powered body (`foeHpMax`); the story's HEART / STAMINA / SPELL column; a boss bar with a tick at each phase threshold (`fromHp01`); small bars over enemies only while hurt (4 s after a hit) or locked, as DOM overlays (0 draw calls; the horde's mesh bars stand down). Each mode's numbers are untouched. |
| `combat.ultimates` | **0** (see below) | Three tiers on the HEAVY button in every fighting mode: a **special** (stick pulled back on a string opener; 40% of the meter), a **finisher** (the foe at or under its threshold and reeling, in reach; free), the **ultimate** (a full meter; once a round, once a wave in the horde, once on each foe in the story and the BR). The beat (`superDirector.ts`): a camera swing on the cinema rig, a hit-stop, a shake, a colour grade, speed lines, an impact frame; no new particles. |
| `combat.clipStingers` | **0** | Before an ultimate, a muted, skippable stinger of at most 2 s from `public/clips/ultimates/<id>.mp4` when the file exists. No clip ships. The story and the BR never play one (their sims do not hold). |

**Flagged — new tuned numbers** (all in `lib/babylon/combat/supers.ts`; each from nothing to the value; the owner's eye is the judge):
- Costs: every special 40% of its mode's meter (chi, chakra, the story's special); a finisher 0; an ultimate the whole meter.
- Damage on a 100-health fighter: specials 16 (the BR's 14); finishers 25 (the BR's 22); ultimates: Karate VS / Mixed Combat keep the
  DRAGON's 26, Showdown keeps the RISING DRAGON FLASH's 38, Duel's new `[PLACEHOLDER] Full-Court Press` 30, the story's
  `[PLACEHOLDER] Downtown` 35, the BR's `[PLACEHOLDER] Lights Out` 30. The story and the BR apply the share to the foe's own pool
  (`superDamageFor`), capped at 20% / 30% / 40% for special / finisher / ultimate. The horde lands its special and finisher through its
  own `HIT_DAMAGE` weights (heavy and a launched finisher); the CHI BURST is unchanged.
- Finisher thresholds: 25% of health in the duels and the horde, 20% in the story and the BR.
- Reach: specials / finishers 2.2–2.6 m, ultimates 2.2–4.6 m (the shipped ones keep theirs).
- The duels' super swings: the special 260 ms startup, 0.7 s stun, 1.8 m knockback, 40 guard chip; the finisher 300 ms, 1.2 s, 3.4 m,
  a guard break (100).
- The beat: special grade 0.3 s, lines 380 ms, hit-stop 70 ms, shake 0.08 / 120 ms; finisher 0.5 s, 520 ms, 85 ms, 0.12 / 180 ms, an
  impact frame, a camera swing; ultimate 0.7 s, 640 ms, 90 ms, 0.14 / 220 ms, an impact frame, a camera swing (the hit-stops sit inside
  the repo's 90 ms cap, `HITSTOP_MAX_MS`, which the FEL hero cam keeps too).

**Flagged — behaviour the switch changes** (at 1 only): the shipped ultimates become once a round (the DRAGON in Karate VS and Mixed
Combat — the rival's too; Showdown's — the rival's too; the horde's CHI BURST once a wave, R1 says "CHI BURST SPENT — NEXT WAVE"). In
Mixed Combat the DRAGON gets the camera swing it never had. Duel's player gets an ultimate (the rival keeps its CRITICAL EDGE).

`assumption:` "staggered" for a finisher = the foe is stunned or staggered at the press (`stunSec > 0 || staggerSec > 0`; the story:
`stunSec > 0`; the horde: `stunUntil` ahead). `assumption:` the bots throw no special or finisher (their brains are unchanged); in the
BR every seat, bots included, reads the same super table off its heavy. `assumption:` names are court words from STORY-PROPOSALS §1.12
that the owner has not used, each `[PLACEHOLDER]` until named; the three shipped names stay.

Hooks: `StringBook.opensAt(now)` (HordeDynamics, additive), `CombatSystem.bossDefOf` / `drainSupers` and the `supers` option (A2),
A3 spends the meter on a super's blow (`via: 'super:<id>'`, once per swing), `foeHpMax` / Duel's `chi` HUD keys.

### Shipped values (combat-hud, measured 2026-12-21)

**Both switches ship 0.** The rule was 1 only where measured inside each mode's phone row. On today's rig four of the seven fighting
modes (Mixed Combat, Duel, Showdown, the Karate horde) are over their rows **with both switches at 0**, so neither switch can be shown
inside them, and both are one global knob; Karate VS and the story sandbox were inside at 0 but each went over in one sideways run at 1
(Karate VS active meshes 66 > 63, another run at 1 read 55; the sandbox one particle burst, 64 > 24). Only the BR is inside at 1 in both
orientations. Otherwise at 1 and at 0 the counts match within the run-to-run spread (the bars are DOM, the beat is a uniform grade,
a DOM speed-line overlay and the camera; no mesh, no particle).

The rig: the esbuild page (`scripts/probes/depth-world/hold.sh` with `ENTRY=../physics-arena/entry.mjs`), `_perf-sweep.mts` 390 × 844
upright and 844 × 390 sideways, DPR 3, the mobile tier, 4× CPU, SwiftShader, `?perf=off`, seed 7, RASTER 4, the sweep's default pad,
12 s of game, `IDLE_REAL_MS=1000` (finish-p7's fix: without it the phone shader pre-warm waits forever on the sweep's frozen clock and
no fighting mode ever reaches READY). Worst frame; draws / active meshes / skinned bodies / particles / texture MB.

| Mode | Row (budget) | Knobs 0, upright · sideways | Knobs 1, upright · sideways | Inside at 1? |
|---|---|---|---|---|
| karate_vs | 162 / 63 / 8 / 5 / 256 | 103/54/6/5/104 · 117/57/6/5/104 | 103/54/6/5/104 · 118/**66**/6/5/104 | no, one sideways run (another run at 1: 55) |
| mixedcombat | 160 / 62 / 8 / 0 / 232 | 120/51/6/**7**/102 · 128/**68**/6/**11**/102 | 125/55/6/**14**/102 · 139/**66**/6/**11**/102 | no; over at 0 |
| duel | 213 / 92 / 3 / 35 / 60 | 179/66/2/**51**/54 · 204/**95**/2/**52**/54 | 179/66/2/**52**/54 · 204/**95**/2/**52**/54 | no; over at 0 |
| showdown | 99 / 51 / 3 / 23 / 86 | **134**/51/2/**51**/74 · **121**/**54**/2/**59**/74 | **118**/51/2/**90**/74 · **132**/**55**/2/**110**/74 | no; over at 0 |
| karate (horde) | 185 / 72 / 16 / 24 / 98 | **281**/**87**/14/15/**115** · **318**/**99**/14/12/**115** | **277**/**85**/14/9/**115** · **314**/**96**/14/9/**115** | no; over at 0 |
| adventure | 83 / 34 / 2 / 24 / 122 | 46/19/1/0/23 · 46/19/1/0/23 | 46/19/1/0/23 · 48/19/1/**64**/23 | no, one sideways particle burst |
| adventure_br | 104 / 41 / 4 / 591 / 203 | 74/35/3/149/127 · 96/40/3/147/127 | 74/35/3/129/127 · 96/40/3/146/127 | yes |

Bold = over the row. **Finding (not this lane's to fix):** Mixed Combat, Duel, Showdown and the Karate horde are over their phone rows
at 0 on this rig (the rows were measured 2026-10-14); the particle max moves a lot between runs of the same fight (Showdown at 1 read
81–110 across three runs, at 0 51–103), so a particle row of 0 or 5 cannot hold any fight that sparks on a hit. The adventure-story row
(`adventure-story`) is measured by the whole-world sweep, not this page, and was not run.

The bot fight (`lib/babylon/combat/supers.botfight.test.ts`, knobs at 1): the story and BR arenas with two bot teams for 60 s and the
meter topped up, no fighter goes from full to KO on one ultimate, one ultimate per attacker and foe, finishers only under the threshold;
the duels' ultimate never exceeds the rival's health at any tier. It passes; it is the proof behind a later flip.

To ship: flip `COMBAT_BARS2` / `COMBAT_ULTIMATES` in `lib/babylon/combat/supers.ts` and the two rows' `def` once the rows are re-measured
(or re-baselined by their owners). Evidence (JPGs and the JSONL of every run): the lane's scratch `combat-hud/evidence/`.

## perf-grade, 2026-12-18 (owner 2026-12-17: the Performance Grade, every mode, 1v1 included; group "Performance grade")

One grade for every mode on one scale, **A+ A A- B+ B B- C+ C C- D F**, with the two or three parts that counted most and one or
two "Next time" tips. Shown on the end card (GameShell's side-card slot, the first side card) and, where the mode has a HUD, as a small
live **GRADE** chip. Kept on this device only (`fel.perfGrade.last.v1`: the last grade per mode, read back as "Last time: B"); no table,
no server write, never sent. It pays nothing: no XP, no credits, no shards. The same grade and the same words for every age: the copy is
coach lines only ("Next time, …"), no shame words, no names, and passes `scripts/lang-guard-tests.ts` (lane/lang-pass, checked against
this tree before it landed).

**Code.** `lib/performance-grade/`: `scale.ts` (the letters and cut lines), `grade.ts` (pure: weighted parts 0..1 → score 0..100 →
letter; the top parts; the tips that cost most), `specs.ts` (one recipe per mode; `NOT_GRADED` lists the rest with a reason),
`bots.ts` (seeded bot matches per mode: the calibration), `live.ts` (the tally a mode registers: counts the grade needs that the
server-bound stats do not carry), `store.ts`, `switches.ts`. UI: `components/games/perf-grade/{grade-card,grade-chip}.tsx`.

**Switches.** `perf.grade` (1) turns the whole grade on or off; `perf.grade<Mode>` per mode. 0 = the end card and the HUD exactly as
before (no card, no chip, nothing stored).

| Mode | Parts (weight) | Shipped |
|---|---|---|
| hoops1v1 | Shooting 30, Shot choice 20, Defence 25, Release timing 15, Moves 10, Scoreboard 25 | **1** (rig-proved) |
| hoops3v3 | Teammate 30 (assists, passes, an unselfish share of the shots), Shooting 25, Help defence 20, Shot choice 15, Overdrive 10, Scoreboard 20 | **1** (rig-proved) |
| threePoint | Shooting 45, Consistency 25, Against the field 30 | 0 |
| dunkContest | Finishing 40, Consistency 25, Against the rival 35 | 0 |
| dunkduel | Against the rival 60, Average dunk 40 | 0 |
| tennis, volleyball | Points won 55, Consistency 20, Court skills 25 (the cage's wall runs, smashes, saves) | 0 |
| tiebreak | Points won 60, Rally length 40 | 0 |
| golf | Scoring 60, Course management 40 | 0 |
| derby | Power 45, Longest hit 20, Against the rival 35 | 0 |
| baseball | Contact 45, Power 10, Plate discipline 20, Runs 25 | 0 |
| soccer | Finishing 40, Keeping 30, Style 30 | 0 |
| football | Yards 40, Evasion 30, Power runs 15, Medal 15 | 0 |
| sprint | Time 45, Rhythm 30, Start 25 | 0 |
| freerun | Lines 30, Clean run 30, Tricks 40 | 0 |
| bigAir | Landing 50, Tricks 50 | 0 |
| skateboarding | Lines and goals 30, Tricks 40, Combos 20, Coins 10 | 0 |
| snowboarding | Lines 40, Clean run 20, Tricks 25, Pace 15 | 0 |
| surfing | Tricks 40, Barrels 25, Combos 20, Speed 15 | 0 |
| velocityKart | Racing line 35, Finish 35, Drifting 15, Medal 15 | 0 |
| aeroAces | Finish 35, Clean flying 25, Stunts 20, Medal 20 | 0 |
| karateVersus, mixedcombat, duel | Rounds 35, Hits landed 30, Guard and parries 20, Specials or Ring control 15 | 0 |
| showdown | Rounds 45, Hits landed 35, Guard and parries 20 | 0 |
| karateEndless | Survival 40, Knockouts 30, Flow 30 | 0 |
| carnival | Events won 50, Points 50 | 0 |
| whoSceneIt | Right answers 55, Streak 25, Categories 20 | 0 |
| brainBrawl | Categories claimed 50, Score 30, Steady answers 20 | 0 |
| dance, music | Timing 40, Consistency 30, Clean run 30 | 0 |

Not graded (`NOT_GRADED`): storyMode (its own chapter results), training (parked), mirror (a coached movement screen, not a game),
irl and acting (no event counts), marketplace and kitchens (pages), the Physics Arena's four games (their own per-game card), made games
(authored rules; a later call). The fights read hits landed and taken only when the fight modes register a tally (`perfLanded`,
`perfTaken`, `perfBlocked`, `perfParried`, `perfSpecials`); none does yet, so their hits part is left out and they ship 0.

**Calibration (TUNED, all new).** Every recipe is checked on 24 seeded bot matches a mode (`bots.ts`, the test file): a good bot B or
better and a passive one D or worse on every seed. The rig then played the real 1v1 and 3v3 (below) and moved three hoops numbers:
the shooting ramp 0.30–0.58 → 0.25–0.55 and shot choice 0.70–1.25 → 0.60–1.15 points a shot (the real release meter is harder than the
model: the rig's scripted player shot 0 of 2 to 3 of 8), and the scoreboard's weight 15 → 25 (1v1) and 10 → 20 (3v3) (a 5-0 win read D).
The other new numbers: the cut lines (A+ 95, A 90, A- 85, B+ 80, B 75, B- 70, C+ 65, C 60, C- 55, D 45), a tip only for a part
under 0.8, few tries count toward the middle of a ramp (`STEADY_TRIES` 4), shooting counts in full from 5 shots (1v1) and 3 (3v3),
the chip reads once a second and shows no letter before 45 s of play and half way to the target.

**The rig** (`scripts/probes/perf-grade/`: the real mode through runMode, hoops-gap's deterministic clock and page bot, the real
`EndScreen` with the grade card in its side-card slot fed the way GameShell feeds it, the chip in a copy of the hosts' top bar; the
dev-only `playTo` seam ends the game at 5 / 7 through the game's own ending). Phone portrait 390×844 and landscape 844×390:

| Run | Score | Card |
|---|---|---|
| 1v1, page bot, seed 7 | 7-2 win | C (63.5): shooting 3 of 8, 4 of 8 releases on time, 3 stops |
| 1v1, page bot, seed 23 | 5-0 win | C- (59.1) |
| 1v1, page bot, seed 11 | 0-6 loss | F (5.7) |
| 1v1, nobody playing | 0-6 loss | F (0) |
| 3v3, page bot + a pass habit, seed 7 | 8-2 win | C (63.3): 3 assists, 6 passes, 7 stops, 1 of 5 shots |
| 3v3, same, seed 11 | 7-4 win | D (52.5) |
| 3v3, nobody playing | 0-8 loss | F (0) |

The chip and the card sit inside the screen in both orientations on every run (the card at y 306, 143 px tall, in portrait, above
Play again; at y 116 in landscape). **Phone rows, before → after:** the chip and the card are DOM; they add no draw, mesh, material or
texture. Measured at the same frame (1808 / 1812) of the same seeded game with `perf.grade` 0 and 1: 1v1 84 → 84 draw calls, 43 → 43
active meshes, 302 → 302 meshes, 182 → 182 materials, 136 → 136 textures; 3v3 170 → 170 draws, 66 → 66 active meshes, 396 → 396,
286 → 286, 169 → 169. No `mobileBudget.json` row or limit changed. Evidence: `/tmp/claude-0/s/588657014458/scratchpad/perf-grade/evidence/`
(`<mode>-<run>-chip<n>-<orientation>.jpg`, `<mode>-<run>-end-<orientation>-<top|card>.jpg`; the canvas is black: the rig runs with
draws off).

Flags:
- `assumption:` spacing (a 3v3 teammate part the brief names) has no event to read, so it is left out; help defence is read from steals,
  blocks and points allowed.
- `assumption:` a release the meter calls "good" counts as on time, with "perfect".
- `assumption:` the party games (carnival, whoSceneIt, brainBrawl) are graded head to head, with no teammate part.
- hoops-gap's page bot throws no pass the 3v3 takes; the rig's good 3v3 run adds a pass press on about half its checks with the ball.

## story-ch2 — Chapter 2 of Open Run (group "Story · chapter 2", lane/story-ch2, 2026-12-18)

Chapter 2 is built from the approved outline (`docs/STORY-PROPOSALS-2026-12.md` §3): 17 beats in World 2 (Stormside Courts). The
chapter's beats pay no XP and no Lab Credits. Its names and words are the owner's since 2026-12-25 (`docs/OWNER-DECISIONS.md`): the
chapter is `placeholder: false`, cites `owner 2026-12-25 (interview)`, and its lines are pinned word for word in `story/data.test.ts`.
Two marks are left: the rim anchor's name (`[PLACEHOLDER] Rim`, not asked about) and the three callers' labels (`[REAL-LIFE SLOT: …]`,
shown to a player as "…": the owner kept them fictional and wrote no line for them).

| Knob | Ships | What it does |
|---|---|---|
| `story.ch2` | **1** (was 0 until 2026-12-25) | 1 = Chapter 2 follows Chapter 1, and the hub's upper gate opens on World 2. 0 = the story exactly as before. |
| `story.ch2Grey` | **1** | The creeping grey: World 2's own materials drain toward grey as the court light falls. It draws nothing while `story.ch2` is 0. |

**Rig** (`scripts/probes/story-ch2/ch2-rig.mts`, port 3921, phone profile: 390×844 DPR 3 touch, SwiftShader, 4× CPU throttle,
raster ×4; the adv-phone sweep's method, plus a skinned-mesh count):

- `JOB=play` (390×844 touch, `?demo=1`, both knobs at 1) plays the whole chapter: 17 beats in order, the end card, no page error,
  XP 0, `boss.shadow` cleared, `ch02.answer` set.
- The same run with the knobs at 0 plays Chapter 1 to its end card, unchanged.

**The `adventure-story` row** (86 draws / 52 active meshes / 8 skinned / 48 MB texture / 80 particles). Each cell is the worst
frame of the sweep as draws / meshes / skinned / texture MB / particles. Portrait and landscape were each measured.

| Where | Knobs | Portrait | Landscape |
|---|---|---|---|
| World 1 sweep (causeway → edge) + the hub facing north | off (before) | 79 / 39 / 6 / 30 / 48 | 79 / 39 / 6 / 30 / 48 |
| World 1 sweep + the hub facing north | on (after) | 78 / 39 / 6 / 30 / 48 | 79 / 39 / 6 / 30 / 48 |
| The hub facing World 2 (`hub.n`) | on | 72 / 33 | 72 / 33 |
| World 2 sweep, beat 4 (the courts) | on | 67 / 37 / 6 / 30 / 0 | 68 / 38 / 6 / 30 / 0 |
| World 2 sweep, beat 14 (the shadow) | on | 82 / 31 / 8 / 39 / 0 | 82 / 34 / 8 / 39 / 0 |

Every cell is inside the row; no limit was raised. Getting there took four cuts, each measured:

1. **World 2 hides past 200 m.** First, with the knob on, World 1 measured 115 / 60 at the arena, because World 2 drew from 330 m away. World 2 now switches off past `FAR_WORLD_M` 200 m. A layer mask was tried first; it left World 2 in the shadow map.
2. **World 1 hides from World 2.** World 1 switches off from World 2 by the same rule.
3. **The hub hides from deep in World 2.** The hub switches off only from deep inside World 2, more than 200 m from it. From World 1 it always draws.
4. **The courts' furniture is one mount.** One Venice dressing mount serves both courts, which saves 5 draws. The furniture and World 2's gates cast no shadow.

The shadow rival's body casts no shadow. Its colours are drained in place: a swapped material undid its body merge, and 8 skinned meshes became 15.

**Why `story.ch2` stayed 0 until 2026-12-25, and what changed.** Both of the brief's conditions held on 2026-12-18, but at 1 the
shipped story's own tests went red (they pinned the story as Chapter 1 only, with the upper gate leading nowhere) and players would
have read placeholder text. On 2026-12-25 the owner named the cast, picked the three open lines, read the whole script and wrote
"I approve this story". The words went in, the knob went 0 → 1, and those tests now pin the two-chapter story (each still holds the
Chapter 1 only case against the knob-off index and map). Also fixed then: finishing Chapter 1 now goes on to Chapter 2 in the same
session (`StorySession.advance`, called when the end card is dismissed); before, Chapter 2 began only after a reload. The rig rows
above are from 2026-12-18 and were not re-run on 2026-12-25: nothing drawn was changed, only words, names and the knob's default.

**The launch card said the same on 2026-12-25** ("Switch it on now"). `shown.test.ts` plays Chapter 2 to its end and no line, choice, name, objective or end card shows a tag
or a note to the owner. The once-per-account chapter pay (rw2) pays it wherever `ADVENTURE_CHAPTER_PAY_ENABLED` is set.

Flags:
- No tuned feel number changed. Every number added (storm radius 7–30 m, the light gains and decays, the 2.2 m wall, the shadow's 9 s
  clock, 55% and 4.5 m ceiling, `FAR_WORLD_M` 200 m) is new and [TUNE].
- `assumption:` the storm does no damage; it greys the court and raises the wall.
- `assumption:` Timeout is the existing slow-time (`mind.slowTime`, held focus on the L trigger).
- `assumption:` the shadow wears the default hero frame in the roster's clothes, drained to grey. Spawning a second copy of the player's own identity look was not attempted.
- `assumption:` a real-life slot shows as "…" to players and in full in review.

Evidence: `/tmp/claude-0/s/588657014458/scratchpad/story-ch2/evidence/` (one JPG per beat, `ch2off-*` for Chapter 1 with the knobs at 0, the perf JSONs).

## city-finish, 2026-12-17 (owner 2026-12-17 "finish everything that's specced": the Nexus campus on, the night look, the chip on the place pages, the house's rooms, the Callboard's daily card; the owner's card c-storm; groups "City · shell", "City · cards and Nexus", "City · life II", "City · restore")

**What you can do now** (`/play/city` only; every menu still opens every page and game directly: the city is never a step in front):
- **The Nexus campus is open** (`city.nexus` **1**): its nine doors and cards on the campus (the Classroom, the Help Desk, the
  Build Floor, the Idea Wall, the Parts Library, the Launch Pad, the Arcade, the Jam Stage and the campus gate). The places that
  need publishing keep saying "opening soon" (`/studio` stays held).
- **Go inside** Evolution Hall's four wings (the hall, the Frame Walls, the Print Studio, the Teacher Wing) and the Nexus Classroom
  and Help Desk (`city.houseRooms` **1**): city-c4a's interior kit re-dressed, one mesh a room, the desk's ring shows the same card
  (every page one tap) and the way out. The Frame Walls' frames stay empty until the owner picks the featured cards (the card says
  so). The Help Desk's free drop-in queue needs new storage, so its card still says it comes later; no queue is built.
- **Today's card to beat** at the Callboard (§4c item 7): one published card a day, from a maker the card rules allow (CARD-SAFE-1:
  a verified adult), with **Beat my card** opening that maker's own live challenge link (`/c/<code>`, the existing ChallengeLink).
  The pick is the same for everyone all day (a seeded pick by the UTC date); with no eligible card nothing is shown. No table, no
  write: `GET /api/city/life` reads it.
- **Back to the city** on the arts', sports' and racing doors' pages: the chip now knows those cards too
  (`lib/adventure/city/cityBackCards.ts`, loaded by the chip only on a page that carries a city mark). A card's game buttons never
  show the chip: §5.4, the game's end screen brings you back beside the door (so the racing grids, which open games only, rely on
  their end screen).
- **Stormside** (`city.stormside` **1**, the owner's card c-storm): its six places as façades and door cards, the Corner Store's
  room, and the Laundromat with them.
- **Night reads on a phone** when the city clock is on (`city.lifeTime` still **0**: the owner looks at the day parts first).

**Knobs**

| Knob | Ships | 0 = |
|---|---|---|
| `city.farTrim` (new, "City · shell") | **1**: the same picture, pixel for pixel (below) | the far mesh with every box face, as before |
| `city.houseRooms` (new, "City · cards and Nexus") | **1**: measured inside the row (below) | the façades and their cards only |
| `city.nexus` | **0 → 1**: measured inside the row with the far trim (below) | the campus's dark arches |
| `city.stormside` | **0 → 1**: the owner's call on card c-storm; re-measured inside the row (below) | their dark arches |
| `city.lifeTime`, `city.weather`, `city.presence` | **0** (unchanged: the owner's cards "walk" and "later") | |

**The far mesh: 4532 → 4116 triangles over C1, the cap (4500) not raised.** `lib/adventure/city/cityFarTrim.ts`: a box face that
lies inside another grounded, untapered box of the far mesh cannot be seen, so it is not built (mostly the backs of door posts and
lintels against a building's wall). A face on the other box's outer face looking the same way, and a roof level with it, are kept.
C1's far mesh is untouched (10558 both ways). With every switch that ships plus the Nexus and the arts, drained: 15090 → 14674
(+4532 → +4116); shipped +4432 → +4024; everything on +3872. `scripts/city-budget-tests.ts` holds the trim's CONTROL (untrimmed is
over the cap) and the trimmed figure under it.
**Pixel check** (`scripts/probes/city-finish/farshots.mjs`, the phone rig, each frame frozen; 7 places, 4 headings each, both
orientations across them): untrimmed vs trimmed **0 pixels changed in all 28 frames**; controls: trimmed vs trimmed 0, the far mesh
hidden 1.2–2.5 M pixels changed, C1's far geometry swapped in changes most headings. Live triangles 15050 → 14642, 0 page errors.
Evidence: `/tmp/claude-0/s/588657014458/scratchpad/city-finish/evidence/far-trim/` (before | after | difference ×16).

**The night look** (`lib/adventure/city/cityTime.ts` `NIGHT_OVER_DUSK`, TUNED: the owner's eye is the judge). City-c9's night read
near black on a phone: the Commons' street at luma ~40 (rain ~24) under a haze brighter than the street. Each value is on top of
env-weather's dusk (env-weather's own looks are unchanged):

| Value | Was | Now | Why |
|---|---|---|---|
| `sunK` | ×0.55 | ×0.8 | a moonlight key that shapes the player (night's sun is still below dusk's: 0.26 vs 0.32) |
| `hemiK` | ×0.72 | ×0.95 | the sky's fill lifts the street (still below dusk's: 0.52 vs 0.55) |
| `envK` | ×0.72 | ×0.95 | reflections with it |
| `exposure` | −6 | +10 | the grade lifts it back: −10 in all, against dusk's −20 |
| `hue` / `density` | 235 / 10 | 225 / 20 | a bluer tint, so night reads as night and not as a dim dusk |
| `midSat` | −6 | −8 | night's colours a little greyer |
| `fogK` | ×1.1 | ×0.77 | the haze is today's own again (×1.0 in all), so the far city's edge stays hidden as by day and the horizon is not a bright band over a dark street |
| `skyK`, `skyGrey` | | unchanged | |

Luma on the phone frames (Rec. 709, 0–255; mean / median; portrait, `scripts/probes/city-finish/daylook.mjs`, the clock on):

| Place, weather | 6:00 | 13:00 | 20:00 (dusk) | 23:00 night, before → after |
|---|---|---|---|---|
| The Commons, clear | 109 / 112 | 111 / 113 | 81 / 83 | 48 / 40 → **64 / 64** |
| The Commons, rain | 99 / 102 | 106 / 110 | 54 / 43 | 39 / 24 → **45 / 36** |
| The square, clear | 152 / 171 | 153 / 172 | 121 / 138 | 75 / 77 → **101 / 116** |
| The square, rain | 140 / 158 | 147 / 168 | 84 / 83 | 58 / 45 → **71 / 70** |
| Highpine, clear | 104 / 108 | 104 / 108 | 76 / 78 | 43 / 38 → **61 / 62** |
| Highpine, rain | 92 / 96 | 100 / 105 | 47 / 40 | (the before frame was cut by the hold's time limit) → **39 / 34** |

The other hours are unchanged by the tune (the same within a level). Every day part measures inside the `city` row (below).

Night stays darker than dusk at every place and in both weathers. Honest read: on the city's brown streets the blue tint is faint,
so night reads as a deep, cool dusk more than as a blue night; rain at night is still the darkest frame (the wet street).
Evidence: `.../city-finish/evidence/night-look/` (`before/`, `after/`: `<place>-<weather>-h<hour>-portrait.jpg` and its luma JSON;
`sheet-<before|after>-<place>.jpg`: the four hours, clear over rain; `cmp-*.jpg`: before | after at 23:00).

**Recommendation.** `city.lifeTime`: yes, after the owner's look at the sheets on a phone: every hour is readable now and the day
parts measure inside the row. `city.weather`: not yet: rain at dusk (env-weather's own dusk, 20:00) and at night reads dark at the
Commons and Highpine (luma ~40 / ~35); a wet-street lift is a separate tune.

**Phone rows** (city-cull's turning rig, `scripts/probes/city-finish/sweep.sh` on :3909: the production profile through the
esbuild page, 390 × 844 upright and 844 × 390 sideways, DPR 3, mobile tier, SwiftShader, SEED 7, a full camera turn, every
heading's worst frame; the `city` row 76 draws / 56 active meshes / 88 MB). Switches on: every switch that ships (with the Nexus,
Stormside, the far trim and the house's rooms) and `city.presence` 1 with three friends round you (`&fake=3`), riding the board, in
the evening. Rows appended to `scripts/probes/city-cull/record.jsonl`; `scripts/city-budget-tests.ts` holds them.

Each cell: the worst frame of a full turn, draws / active meshes, upright · sideways. "Before" is the record's last row there
(city-flip's and city-c10's, 2026-12-16/17: Nexus on where it was measured, no friends, fewer switches shipped then). "Shipped" =
every switch that ships after this lane, presence 0. "+ 3 friends" = the same with `city.presence` 1 and `&fake=3`.

| Place | Before | Shipped | + 3 friends |
|---|---|---|---|
| The Commons' stop (tightest) | 75/54 · 75/55 | 74/53 · 74/54 | 75/54 · 75/55 |
| The Nexus campus gate | 65/43 · 63/46 | — | 65/43 · 67/49 |
| The Jam Stage | 69/46 · 70/48 | — | 73/50 · 74/52 |
| The Classroom | 68/45 · 70/49 | — | 71/48 · 73/52 |
| The Help Desk | 69/46 · 69/49 | — | 73/50 · 73/53 |
| The Launch Pad | 68/45 · 69/48 | — | 72/49 · 73/52 |
| The Arcade | 52/31 · 53/36 | — | 55/34 · 57/39 |
| The Build Floor | 52/31 · 53/35 | — | 55/34 · 57/37 |
| The Idea Wall | 42/21 · 42/23 | — | — · 46/27 |
| The Parts Library | 40/19 · 41/23 | — | — · 45/27 |
| Soundcheck Row's stop (nearest the Classroom, Help Desk, Idea Wall, Library, Arcade) | 60/38 · 62/45 | — | 64/43 · 66/50 |
| Cedar's stop (nearest the gate and the Build Floor) | 60/36 · 60/42 | — | 63/40 · 64/47 |
| Stormside's stop | (city-c7: 43/19 · 44/20 on its own rig) | 44/23 · 44/26 | 45/24 · 45/27 (drained preview the same) |
| The Laundromat | — | 53/30 · 53/35 | 54/31 · 54/36 |
| The six house rooms (each) | — | 35/12 · 35/12 | 35/12 · 35/12 |
| The Highpine Lift | 69/46 · 71/54 | 70/47 · 73/56 (on the row) | 71/48 · **74/57 (over by 1 mesh)** |
| Highpine's start grid | 70/48 · 71/52 | — | 73/51 · 74/55 |
| Venice's bike path | 70/47 · 71/48 | — | — · 74/52 |

**Day parts** (the Commons' stop, the clock on, rain, + 3 friends, riding the board): morning 75/54 · 75/55, midday 75/54 ·
75/55, evening 76/55 · 76/56, night 76/55 · 76/56: inside the row (night and evening **on** it, with two switches that ship 0 on).
Texture unchanged (no texture added), 0 page errors, a full turn (25 headings) every run.

**Finding (city-c10's presence, ships 0): one active mesh over at the Highpine Lift.** Sideways, riding the board, three friends
round you: 74 / 57 against 56. Controls on the same frame (`scripts/probes/city-finish/`, not in the record): the Nexus 0 with
friends 74 / 57, the Nexus 1 without friends 73 / 56, both 0 73 / 56. So the Nexus adds nothing there; the friends' one mesh does,
on a frame the shipped city already fills (Venice's courts are drawn from the Lift, and the board adds its two meshes). Not
fixed here: `city.presence` ships 0 and is the owner's "later"; before it ships, that frame needs one mesh back (city-c10's lane).
The guard now prints rows with friends instead of holding them (`city.presence` joins its switch list at its shipped 0, as every
switch that ships 0 is there): the shipped rows are the ones it holds.

**Flags and assumptions.**
- TUNED feel numbers: `NIGHT_OVER_DUSK` only (the table above, from → to → why). No speed, camera, timing or budget number changed;
  no row, cap or limit raised.
- Not a relaxed test: the knob test's Stormside default pin moved 0 → 1 with the owner's card; the shipped-switch lists in
  `cityDoors.test.ts` and `cityServices.test.ts` now carry the Nexus at 1; `roomKit.test.ts`'s walked-rooms checks now cover the
  house's rooms too (more coverage).
- `assumption:` the daily card offers the maker's challenge link in the card's own game first, else their newest live one; links
  are live for 48 h, so a maker with no live link is not picked that day.
- `assumption:` a maker's live challenge links are public by design (anyone with the code can play them), so showing one at the
  Callboard tells no one anything new; the card itself passes CARD-SAFE-1 as every city card does.
- `assumption:` the day is the UTC date (one pick for everyone at once).
- `assumption:` the Frame Walls show empty frames until the owner picks featured cards (no card is invented).
- The far trim leaves out faces only a camera inside a building could see (the city never puts it there).
- The chip on game buttons is left out on purpose (§5.4 step 4): the racing cards open games only, so on their pages the chip is
  never shown; their end screen returns you.

**What is left.** The Help Desk's drop-in queue (needs new storage: an owner decision); the publishing rooms (with `/studio`);
the Frame Walls' cards (the owner's picks); turning on `city.lifeTime` (the owner's look) and `city.weather` (a wet-street tune
first); `city.presence` (netd redeploy and the two-phone test, city-c10).

## models-c, 2026-12-22 (docs/MODELS-PASS-AUDIT.md §5 phases 2, 3, 4, 5 and 10: the creatures; group "Art · models", lane/models-c)

Four switches, each judged on the audit's §4 bar (0 restores today; every reachable phone row re-measured upright and sideways and
inside; the pictures before beside after at play distance and close up; no gameplay number moved; a failing build falls back; the
full gate). A switch ships 1 only when the whole bar is met.

| Knob | Ships | What 1 does | Why it ships what it ships |
|---|---|---|---|
| `art.creatureBodyV1` | **0** | The partner on the road (the story, the Coast, the Battle Royale) and the Coast's four creatures wear the garden's body, its parts baked into one vertex-coloured mesh (`lib/sanctuary/bodyBake.ts`, `lib/babylon/adventure/world/creatureBody.ts`), moved by the garden's own `animateBody` from the road's speed and air | Phone cost met (a road creature +3 draws / +1 mesh against the capsule's +7 / +3) and every row held, but two parts of the bar are not: the mode pictures (the story, the Coast and the BR at play distance, in the modes) were not shot, and on the sheets the body reads about a fifth smaller at play distance than the capsule it replaces (the pup at stage 2: 161 → 129 px tall on the phone; the garden's own size, which the road does not wear: an owner's call). The close-ups are far better (a face, legs, paws, wings). |
| `art.creatureGait` | **1** | Every garden body plants its feet: a stance foot moves back at exactly the ground speed, the stride lengthens with speed, the sprout hops, a lean into turns, the head leads (`lib/sanctuary/gait.ts`) | Bar met: foot slide 100 % → 0–0.2 % (pup), 0 % (strider), 0.8–3.9 % (sprout hop), walk and run, every stage (`scripts/probes/models-c/gait-measure.ts`); no mesh added, so the `sanctuary` row is today's; the move frames on the sheets plant. Visual only: no speed, path or timing changed. |
| `art.foeBodiesV1` | **0** | The story's foes and bosses as stand-ins that move, built in code from ART-PROMPTS §3b (the Glint an orb with ribbons, the Skitter a bramble critter, the Flyer a wind sprite, the Brute and Stonebanner stacked stone, the Caster, the Swarmling, the Stillwarden a stone gatekeeper with its two weak points set in its surface); one mesh each; the tell leans, the strike, a flinch, a collapse, all from the defs' own timings (`lib/babylon/adventure/world/foeBodies.ts`) | Rows held (story worst frame 79 → 80 draws of 86, meshes 39 → 38 of 52; the boss on the phone 15 → 11 draws), capsules and weak points pinned by tests, a failing build falls back to the primitives. Not met: the play distance. Drawn inside their capsules, the brute and Stonebanner read smaller and quieter than the boxes they replace (phone play distance 395 → 318 and 477 → 389 px; Stonebanner was a loud red box, it is now brown stone with a red banner). The Stillwarden is better at both distances. An owner's eye call. |
| `art.growthReads` | **0** | The garden body at console intent: a mouth and brows the five faces move, membrane wings over three bones, paws, marks that read at play distance, the evolution eased in over 1.1 s with a burst of the element's light, and the body baked to one mesh in the garden | The `sanctuary` row falls (sideways 183 → 115 draws, worst 232 → 161; meshes worst 154 → 131) and the sheets read better at both distances, but the phase's own bar is the full 3 × 3 × 3 sheet (shape × stage × line, 27 tiles), and five garden subjects were shot. |

Phone rows (this lane's sweeps, `_perf-sweep.mts` SEED 7, RASTER 4, THROTTLE 4; story: `phone-rig.mts JOB=perf`), the four knobs at 0
→ all four at 1, typical frame (worst frame), as draws / active meshes / texture MB (GPU):

| Row (budget) | Upright | Sideways |
|---|---|---|
| `sanctuary` (279 / 185 / 60) | 136 (176) / 58 (98) / 50 → 86 (106) / 56 (76) / 50 | 183 (232) / 105 (154) / 50 → 115 (161) / 85 (131) / 50 |
| `coast_zone` (164 / 81 / 76) | 80 (111) / 36 (49) / **84** → 71 (100) / 34 (47) / **84** | 89 (126) / 45 (63) / **84** → 82 (117) / 43 (61) / **84** |
| `adventure_br` (104 / 41 / 203) | 65 (90) / 31 (35) / 147 → the same | 67 (91) / 31 (37) / 147 → the same |
| `adventure-story` (86 / 52 / 48) | worst 79 / 39 / 30 → 80 / 38 / 30 | worst 79 / 39 / 30 → 80 / 38 / 30 |

As shipped (only `art.creatureGait` 1, which adds no mesh) every row is its knobs-at-0 value. Finding, not this lane's: `coast_zone`
reads **84 MB** of texture on both sides, with every knob at 0, against its 76 (the file records 63 measured); nothing
here touches a texture. The BR sweep shows no change at all: its page's partner did not draw differently (`assumption:` the BR bots
wear the default look and the sweep's camera frames the player's body, not the partner's).

**Flags.** No tuned feel number, speed, camera, timing, hitbox or budget moved. Tests moved with the design, none relaxed:
`bodyBake.test.ts` checks the vertex colour is the material's diffuse (the baked material's colour step moved before the lights, see
below), `gait.test.ts` pins the shipped 1 and that 0 keeps the sine. The baked material: Babylon's standard material clamps
(light × diffuse + glow) before it multiplies by the vertex colour, so a white-diffuse bake under the golden rig's bright sun read
darker and redder than the parts; a small material plugin (`BakeColourPlugin`) makes the vertex colour the diffuse, so the lit colour
is the part's own (the sheets: before and after now match in colour).

## perf-carry (lane/perf-carry, 2026-12-17): crowds share their animation texture; the skin-hiding baked into the body files

Three new knobs, appended at the end of `lib/feel-panel/knobs.ts`:

| Knob | Group | Ships | What it does |
|---|---|---|---|
| `crowd.shareVat` | Crowd | **1** | Every crowd (the Venice watchers, the court watchers, the arena crowds) shares its body's vertex-animation manager, as the city's crowd already did. 0 = each fan block copies the animation texture, as before. |
| `kit.bakedHide` | Kit · fit | **0** | A kit body or forge rival hides the skin under its clothes from bits stored in its file, before the first frame. 0 = the skin is measured and hidden after the first frame, as before. |
| `perf.mergeAfterFit` | Hoops · phone budget | **0** | The body merge waits until the body's fitting has finished, so a body merges once. 0 = the merge settles on its own 12-frame clock, as before. |

**crowd.shareVat (ships 1).** A cloned crowd block deep-copied its animation manager, and that copy cloned the animation texture
(a stray texture of about 0.17 MB per block). Sharing cannot make fans move in step, because each fan's place in its loop lives in
its own per-instance setting, not in the manager. Measured on the probe (`scripts/probes/perf-carry/spawn.mts JOB=crowd`, Venice's
phone watchers): every fan's loop offset is the same with the knob at 0 and at 1, and all six offsets are different. With the knob
at 1 a re-mount adds 0 textures; at 0 it adds 4. The figures still animate between frames.

Phone rows, measured on the same profile as `mobileBudget.json` (esbuild static page, 390×844 and 844×390, DPR 3, mobile tier,
4× CPU throttle, SwiftShader, SEED 7, RASTER 4, `?perf=off`). Texture memory is on the GPU, and the same in both orientations:

| Row | Texture MB, shareVat 0 → 1 | Budget | Draws (worst) | Active meshes (worst) |
|---|---|---|---|---|
| venice_hub | 85.75 → 85.07 | 88 | 58 / 62 (unchanged) | 35 / 42 (unchanged) |
| city (standing in Venice) | 85.16 → 84.48 | 88 | 58 / 62 (unchanged) | 35 / 42 (unchanged) |
| onevone | 133.16 → 132.82 | 156 | 86 / 98 (unchanged) | 45 / 53 (unchanged) |
| threevthree | 169.36 → 169.03 | 174 | 186 / 187 (unchanged) | 72 / 73 (unchanged) |
| dunk | 202.27 → 202.27 | 220 | 83 / 130 vs 81 / 130 | 57 / 76 (unchanged) |

No budget was raised or lowered, and every row is inside its limits. threepoint was not re-measured: the change only removes a
texture copy, so it cannot add a draw, a mesh or a megabyte. threevthree reads 169.4 MB with the knob at 0 on today's release,
above the 166 MB its row records, but still under its 174 MB budget. That is a finding, not something this lane changed.

**kit.bakedHide and perf.mergeAfterFit (both ship 0, measured not safe to turn on).**
- *The bake:* `scripts/avatar/kit-fit/hide-bake.ts` runs the real fitting headless on every kit body file (male and female, desktop,
  phone and phone KTX2) and on the 24 forge rivals, in the idle pose one frame in. It measures each garment alone on the exact
  surfaces the fitting measures. For every top × short pair it checks that the union of those masks equals the fitting's own mask,
  vertex for vertex, and it stops if they differ. It then writes the bits to the Body node's `extras.felHide`.
- *What changed in the files:* only the JSON chunk. Every BIN byte is the same. The kit files grew by about 35 KB and each rival by
  about 10 KB. `scripts/kit-hide-tests.ts` holds that.
- *Headless:* with the knob at 1, the body wears exactly the runtime mask's indices when applyKit returns, before any frame
  (`bodyHideBake.test.ts`, ace).
- *In the browser,* through the real spawn (`spawn.mts JOB=shots` and `JOB=time`, the phone profile), it is not equivalent:
  - *A later re-mask takes over.* A body's late accessory fit re-runs the mask through `withSiblings`, which reads only the
    body's direct siblings. That leaves out the shoes, which are multi-primitive meshes one level down, so the mask the player
    finally wears hides no foot skin. The bits do hide it: 2,532 to 2,563 foot vertices more than that final mask on every body
    measured.
  - *The settled frame differs a little.* After that re-mask, the settled frame with the knob at 1 still differs from the frame
    at 0 on every rival by 94 to 151 pixels (largest step 66 to 72 of 255), where two spawns at 0 differ by 0 pixels. The tight
    fit tightens the clothes once, over the skin that the first mask hides, so a different first mask leaves slightly different
    clothes.
  - *No measured spawn-time gain.* The first 30 frames take 544 to 665 ms at 1 and 567 to 682 ms at 0 (male, ace, grit; 4×
    throttle; warm), which is within run-to-run noise. Every spawn merged once (12 frames after the mask) with 0 dissolves at both
    settings, so the merge, unmerge and merge again that §9.5 described does not happen on this rig.
- *What turning it on would need:* the re-mask's mesh list fixed to include nested garment meshes, and the tight fit made
  independent of which mask came first. Both change today's look, so that is the owner's call.

Evidence (JPGs and JSON): `/tmp/claude-0/s/588657014458/scratchpad/perf-carry/evidence/` (`crowd/`, `spawn-shots/` with the
before-bake / baked-knob-off / baked-knob-on set for the kits on phone, desktop and phone KTX2 and for 4 rivals, `spawn-time/`,
`phone-rows/`).

- *Re-baked file, knob 0, against the file before the bake:* 0 px on the male kit and on every rival.
- *The female kit:* differs by about 2,300 to 2,650 px, but two spawns of the same file differ by 5,000 to 5,700 px (that shot
  is not deterministic), so the difference is inside its noise.

Flags:
- `crowd.shareVat` ships 1. This is a behaviour change, not a relaxed test: `cityLifeCrowd.test.ts` pinned that only the city
  opts in, and it now pins that every other crowd opts in through the knob.
- Re-pinned: in `meshyProps.draco.test.ts`, `fel-kit-male.glb`'s whole-file sha moved from `d2aa002f…` to `e68e3a16…` and its
  JSON-rest sha from `bf2a2e43…` to `045e030b…`. Its 54-view geometry hash did not change. The bake also updated the source
  `sha256` values in `bodyLods.json` (the geometry is the same, so the LOD sets are current).
- `scripts/avatar/kit-fit/glb.ts` `rigPrint` ignores `extras.felHide`, so the kit-fit rig pins stand as they were.
- Finding, not changed: any re-mask that goes through `bodyMask.withSiblings` (the accessories' late fit, `kit.ts`'s sibling
  re-fit) drops multi-primitive garments such as the evo shoe, so the shoe stops hiding the foot after that re-mask.
- `assumption:` the bake pose is `idle_stand` one frame in (CharacterLibrary's base loop), mode onevone. In the browser the bits
  and the runtime mask disagree on up to 60 non-foot vertices per rival.

### perf-carry, coast add-on (2026-12-18): the coast_zone phone row back inside its limits

The coordinator's add-on: lane/sanctuary-finish found the coast_zone phone row over its limits on lane/finish-release as shipped
(walking from the Landing into its gate ring, with no sanctuary change: sideways 185 draws / 103 active meshes / 84 MB textures, upright
124-136 / 66 / 84 MB, against the row's 164 / 81 / 76). The row's budget is not raised.

*What pushed it over:* the four townsfolk. Each is a forge rival standing on the street (visual/Onlookers), and on the phone each
loaded its full body file. They come one a frame, and on the phone each is joined into one mesh (perf.bodyMergeOn) a few frames after
it lands, but the four land close together, so for a moment all four are drawn in pieces at once. Measured at the gate ring on
finish-release's code (`crowd.shareVat` 0, every other knob as shipped):
- the 4 townsfolk hold 37.3 MB of the 84.02 MB of textures (110 textures), and about 60 draws and 46 meshes of the worst frames;
- with `coast.townsfolk` 0 the same walk reads 46.5 MB, 113 draws, 58 meshes sideways;
- once every body is joined the frame is inside (sideways 151 draws / 69 meshes): the worst frame is the spawn window.

`assumption:` the row (136 / 67 / 63 MB) was measured in a 6 s window that ended before the townsfolk landed (they land 9 to 16 s in on
this rig), so it never saw them.

*Two new knobs (group "Coast · zone"), both shipped on:*
- `coast.townsfolkLod` 0 -> 1: on the phone tier each townsperson loads its LOD2 file (a quarter of the triangles, 512 KTX2 maps), the
  autoLod rule for a body that is not you, whatever `perf.autoLod` says. Desktop and TV are not touched.
  (`lib/babylon/core/CharacterLibrary.ts` SpawnOpts.phoneLod, `lib/babylon/visual/Onlookers.ts` opts.phoneLod.)
- `coast.townsfolkWaitMerge` 0 -> 3 s: the next townsperson is asked for only once the last one is joined into one mesh, or after
  3 s. A body with no join (desktop, TV) does not wait. (`Onlookers` opts.nextAfterMergeSec, read through a new read-only
  `bodyMergeState(scene, root)` in `lib/babylon/core/bodyMerge.ts`.) `assumption:` 3 s as the cap; every body joined well inside it.

Measured on the phone profile (390x844 / 844x390, DPR 3, mobile, SwiftShader, RASTER 4, SEED 7, ?perf=off), the esbuild coast page
(`scripts/probes/perf-carry/coast-{entry,build,inv}`), 22 s from playable, the worst frame of the run, one run per setting
(draws / active meshes / texture MB on the GPU):

| at | setting | upright | sideways |
|---|---|---|---|
| gate ring (drive 85,19) | finish-release (both 0, shareVat 0) | 137 / 69 / 84.0 | **171 / 105 / 84.0** |
| gate ring | townsfolkLod 1 only | 142 / 70 / 50.1 | **168 / 103** / 50.1 |
| gate ring | townsfolkWaitMerge 3 only | 123 / 58 / **84.0** | 160 / 73 / **84.0** |
| gate ring | both | 111 / 55 / 50.1 | 154 / 73 / 50.1 |
| gate ring | both, shareVat 1 (as shipped) | 124 / 54 / 50.1 | 146 / 73 / 50.1 |
| the zone spawn | finish-release | 102 / 46 / 84.0 | 124 / 58 / 84.0 |
| the zone spawn | both | 102 / 46 / 50.1 | 114 / 58 / 50.1 |
| the street (drive 104,22) | finish-release | 149 / 80 / 84.0 | **171 / 104 / 84.0** |
| the street | both | 130 / 59 / 50.1 | 139 / 75 / 50.1 |

Row: 164 / 81 / 76 MB. Bold = over. Both knobs together are inside it everywhere measured, in both orientations; neither alone is.
Bodies are 5 in every run (the player and 4 townsfolk, as before); particles not changed by this work. The row's numbers in
`mobileBudget.json` are not re-written (that file is not this lane's). Evidence: `/tmp/claude-0/s/588657014458/scratchpad/perf-carry/evidence/coast/`
(a JPG and the full inventory JSON per run).

Not seen: a close look at a LOD2 townsperson. The probe's shots show them only at street distance, where they read the same.

Re-measured after merging finish-release 5af1aa59 (with lane/sanctuary-finish's gate sign by the Landing), the same rig, as shipped
(no feel override) against everything new off (`coast.townsfolkLod` 0, `coast.townsfolkWaitMerge` 0, `crowd.shareVat` 0):

| at | setting | upright | sideways |
|---|---|---|---|
| gate ring | before | 142 / 69 / 84.0 | **175 / 103 / 84.0** |
| gate ring | as shipped | 125 / 54 / 50.1 | 149 / 72 / 50.1 |
| the street | before | 149 / 81 / **84.0** | **174 / 104 / 84.0** |
| the street | as shipped | 130 / 59 / 50.1 | 138 / 75 / 50.1 |

(`evidence/coast/coast-inv6/`.)

Re-measured again after merging finish-release e0240487 (movement-depth's Coast changes, coast.assetDetail among them; story-ch2), the
same rig and settings:

| at | setting | upright | sideways |
|---|---|---|---|
| gate ring | before | 137 / 69 / 84.0 | **170 / 104 / 84.0** |
| gate ring | as shipped | 113 / 53 / 50.1 | 155 / 74 / 50.1 |
| the street | before | 149 / 81 / **84.0** | **173 / 104 / 84.0** |
| the street | as shipped | 130 / 59 / 50.1 | 140 / 75 / 50.1 |

(`evidence/coast/coast-inv7/`.)

And after merging finish-release f06df132 (the owner's FEL Look switches, look.fel*, all on; models-audit), the same rig and settings:

| at | setting | upright | sideways |
|---|---|---|---|
| gate ring | before | 137 / 69 / 84.0 | **173 / 104 / 84.0** |
| gate ring | as shipped | 112 / 60 / 50.1 | 155 / 81 / 50.1 |
| the street | before | 149 / 80 / **84.0** | **173 / 105 / 84.0** |
| the street | as shipped | 128 / 59 / 50.1 | 139 / 78 / 50.1 |

Inside, but sideways at the gate ring the active meshes reach the row's 81 exactly (one frame in the first 14 s, while the townsfolk
were still landing; 73 once they had): no headroom left there. A finding for the owner, not changed here. (`evidence/coast/coast-inv8/`.)

## rewards-a — training day, honest counters, chapter pay, share to earn (groups "Rewards · training", "Rewards · counters", "Rewards · story", "Rewards · sharing", lane/rewards-a, 2026-12-21)

Owner 2026-12-17: "Rewards, upgrades, fitness tie in", yes to the rewards calls as recommended, and "include sharing the game as a
way to earn rewards". Every piece is its own switch (`lib/rewards/switches.ts`); a switch ships 1 only with its proof. The server
reads them as constants (`feel()` returns the default there), so a device override never moves a payout.

| Knob | Ships | What it does | Proof |
|---|---|---|---|
| `rewards.trainStreak` | **1** | A finished coach session or a saved Mirror set counts the play streak day, as a FEL program day does. No Lab Credits. | `training-day-pg.ts`: 8 concurrent calls, one streak day |
| `rewards.trainDayXp` | **1** | A training day (drill, program, coach session or Mirror set) pays 20 XP once a Pacific day, inside the day's 50,000 XP cap. | same probe: one tick, 20 XP once; 3 sources, 1 tick |
| `rewards.trainLine` | **1** | Train shows "Trained today" and the training weeks. Also needs the server env `TRAINING_DAYS_ENABLED`, which is off. | the probe's view check; nothing shows until the env is set |
| `rewards.streakUncapped` | **1** | The streak counter counts past 7. Streak Lab Credits still stop at day 7 (5 × min(day, 7)). | `streakSim.test.ts`: 30-day sim, Lab Credits identical |
| `rewards.streakPtDay` | **0** | The streak day by the Pacific calendar, not a rolling 24 h. It moves when streak Lab Credits are paid: the owner's call. | — |
| `rewards.prqSplit` | **0** | The profile's PRQ as "N measured · M from play". Not shown to the owner on a screen yet. | — |
| `rewards.endCardProfileShards` | **0** (was 1) | The end card's profile "+N shards" tile. rw4: stop showing it. | end-card before/after pictures |
| `rewards.winLcCap` | **1** | Lab Credits from wins stop at 150 a Pacific day (10 wins at 15). The streak's Lab Credits are not capped. | `winLcCap.test.ts` |
| `rewards.chapterPay` | **1** | A finished story chapter pays once per account: 2,000 XP (inside the day cap), 300 season XP, 100 Lab Credits and its earned-only look. Also needs the server env `ADVENTURE_CHAPTER_PAY_ENABLED`, which is off. | `chapter-pay-pg.ts`: once per account, refusals, 0 pays nothing |
| `rewards.shareRef` | **1** | Every share sheet carries the sharer's `?ref=` link, verified adults only. | `shareRef.test.ts`: teen and unknown-age links carry no code |
| `rewards.shareButton` | **1** | "Share FEL" on the end card and the profile, and "Friends you brought: N" under it (adults). The tap pays nothing. | `shareRef.test.ts`: the tap makes no request |
| `rewards.friendsLadder` | **1** | Earned-only looks at 1, 3, 5 and 10 friends who finish week one. Looks only. | `friendsLadder.test.ts`, `friends-ladder-pg.ts` |

The probes run on a throwaway Postgres 16 cluster (`scripts/probes/rewards-a/pg.sh`: initdb in the scratchpad, the schema from
`prisma/schema.prisma` as SQL, never `db push` or `migrate`), port 3951 inside a gate hold. The end-card pictures come from the real
`EndScreen` on the esbuild rig (`scripts/probes/rewards-a/ui-{entry,build,shots}`). Evidence:
`/tmp/claude-0/s/588657014458/scratchpad/rewards-a/evidence/`.

Results: `training-day-pg.ts` 19/19, `chapter-pay-pg.ts` 22/22, `friends-ladder-pg.ts` 16/16 (each with a mutation control that
shows the race or the read it says is closed); the end card before shows "+2 Shards", after shows none (the same run).

Tests changed for intended behaviour (named here so nobody has to find them in the diff):
- `lib/session-payout.test.ts`: the 8346808f reference streak now lets the counter pass 7 when `rewards.streakUncapped` is on;
  its Lab Credits stay 5 × min(day, 7), so the money assertions are unchanged.
- `lib/privacy/scan-save-mirror-sessions.test.ts` and `tests/mirror-progress/sessions-progress-route.test.ts`: a saved Mirror set
  now also writes the player's own profile and wallet (the training day). The set is still the first write, nothing else of
  anyone's is written, and a new assertion checks the ledger row carries nothing of the set.

No new table: the training day's tick and a chapter's start are zero-delta ledger rows, a chapter's pay is its 100 Lab Credits
row (unique key `adventure:<chapterId>:<userId>`), looks are `OwnedWearable` rows, the ladder reads `ReferralConversion` and the
week-one ledger rows.

Flags:
- `assumption:` `WIN_LC_DAILY_CAP` 150 (the plan's example).
- `assumption:` 90 seconds a checkpoint is the floor for a chapter claim (15 minutes for Chapter 1's 10 checkpoints).
- `assumption:` the training kinds: the drill by its focus, Mirror form, coach and program strength, the movement screen mobility.
- `assumption:` "Friends you brought" counts friends who joined through the link; the ladder counts those who finished week one.
- `[PLACEHOLDER]` names on the six earned-only looks.

## models-k, 2026-12-22 (docs/MODELS-PASS-AUDIT.md §5 phases 8 and 9: the Kaelor line and the creature loader; group "Art · models")

The owner picked Kaelor version A on 2026-12-22 (OWNER-DECISIONS, "the models pass: Kaelor"). Two switches, each judged on the audit's
§4 bar.

| Knob | Ships | What 1 does | Why it ships so |
|---|---|---|---|
| `art.kaelorLine` | **1** | A grown partner (stage 2) grows Kaelor's frame: two swept membrane wings raised in a V, a long tail with a fin, a brow horn, a chest plate, in its own colours and with its own head. The finish follows the care line: Ember (War: glowing veins on the wings, back and tail, a horn 1.5x), Sand (Swift: wings 1.15x and pale, sand-gold bands on the wings, back and tail), Tide (Sage: fins at the elbows and on the tail, a water-blue membrane and a sheen down the back), Court (no line: three claws a foot, court lines and an arc on each wing). A finish shows once its chapter opened it (Ember, Court: from the start; Sand: ch06; Tide: ch07); before that, the bare frame. | The `sanctuary` row holds in every finish (below); the road rows cannot be reached by it alone (below); 0 builds today's body (tested); the sheet of 3 species x 4 finishes. |
| `art.partnersV2` | **0** | A creature with art files loads them through `lib/babylon/creatures/creatureLoader.ts` and its Gate 0; the procedural body otherwise. | No creature art has arrived and no mode calls the loader yet (PLAN-ART's name; it turns on with the first file). |

**The `sanctuary` row** (`scripts/probes/models-k/rows.sh`: `_perf-sweep.mts`, the fullest garden, `seed=1&met=all`, 7 creatures, SEED
7, RASTER 4, THROTTLE 4, the page built from this lane; the worst frame, draws / active meshes; budget 279 / 185 for both). The
partner is a stage-2 cinderpup (the quad, the heaviest frame: 27-28 meshes trimmed) with care toward each line, chapter 7 open:

| Finish (care) | Upright, knob 0 → 1 | Sideways, knob 0 → 1 |
|---|---|---|
| Ember (power) | 182 / 101 → 206 / 113 | 238 / 157 → 263 / 170 |
| Sand (speed) | 180 / 100 → 204 / 112 | 236 / 156 → 261 / 169 |
| Tide (focus) | 182 / 101 → 205 / 112 | 238 / 157 → 263 / 170 |
| Court (none) | 180 / 100 → 207 / 113 | 236 / 156 → **265 / 171** (the worst; 14 / 14 left) |

The other two species, knob 1: a stage-2 strideraptor in Sand 200 / 110 upright, 257 / 167 sideways; a stage-2 gardenite in Tide
203 / 109, 256 / 162. Every run inside (the sweep's own CHECK).
Texture 49.6 MB GPU in every run (budget 60); no errors. With lane C's `art.growthReads` 1 (the garden bodies baked to one mesh each),
the frame costs nothing: Court 161 / 131 sideways with or without it (106 / 76 upright).

**The road rows (`adventure-story`, `coast_zone`, `adventure_br`).** The frame reaches the road only through lane C's
`art.creatureBodyV1` (`partnerRoadSpec`), which ships 0: at 0 the road draws the capsule and `art.kaelorLine` changes nothing there.
With `art.creatureBodyV1` 1 the grown partner is still one baked mesh (12 draws, 1 mesh on the gallery, before and after, every finish
shot), inside the capsule's height (1.8 m) and reach (1.05 m) in every species x finish (`kaelorLine.test.ts`). Not re-swept: the zone
page's partner is a guest's (not grown), so a sweep would not show the frame.

**Numbers.** No tuned feel number, no gameplay number, no budget. New constants of this lane (`kaelorLine.ts`, marked `[new, this
lane]`): the frame per shape (span, tail, tail radius, horn), SWEEP 0.32, LIFT 0.5 (from 0.16 after the first sheet: the membrane read
as a stick), SAND_SPAN 1.15, EMBER_HORN 1.5, the finish colours; `creatureLoader.ts` RUN_MPS 2.5 and ACT_CLIP.

**Phase 9, the loader.** `creatureGate.ts` (one prefix, at most 70 bones, the eight clips, the five faces; materials and triangles are
notes, never failures), `creatureLoader.ts` (one LOD per load: LOD0 desktop and TV, the last on a phone; clips in the file or as
separate files retargeted by node name; the gate before anything is added; any failure falls back to the procedural body),
`scripts/creature-gate-tests.ts`. The shipped ride dragon passes its own rules (65 `DR_` bones, its eight clips and five morphs; 6
materials is a note) and loads, plays and disposes through it at each LOD; as a partner it fails, naming the missing clips and faces.
The ride dragon stays unmounted (call 4). The people counter (`skinnedBodies.ts`) skips a skeleton the loader tagged, so creatures never
count as people. The people's look passes pick bodies by `m.skeleton` (lane C's note); a loaded creature is handled there on
purpose: its meshes carry AnimeInk's own `felNoInk` skip (no outline draws, as the procedural bodies have none), and it takes the rim,
ramp and kicker material plugins as a person does (no draw of their own). Phase 9's bar, the garden with 7 creatures at LOD2, measured on the gallery's phone profile (the subject alone, the
control's 8 / 1 taken off, play camera): today's seven procedural bodies 81 draws / 60 meshes; seven ride dragons at LOD2 (the heaviest
file we have, 6 materials, twice the brief's 3) 63 / 49; seven fixture creatures 10 / 14. `assumption:` a creature file inside the
brief costs no more than the dragon, so the `sanctuary` row with 7 at LOD2 is at most today's (an estimate from the gallery, not the
row's own sweep: that waits for the first file).

**Flags and assumptions.**
- The finishes' colours go through lane C's bake path (`partColour`, `BakeColourPlugin`): each part is a `StandardMaterial` with its
  diffuse and emissive, as the garden's parts; the baked sheet (lane C's knobs on) keeps the colours.
- `assumption:` Ember and Court open from the start (the card ties only Sand and Tide to chapters). Chapters 6 and 7 do not exist yet,
  so today Swift and Sage partners show the bare frame.
- `assumption:` the strider keeps its two legs; the tail, horn and plate arrive with the evolution's size ease (only the wings grow in
  from nothing: easing the rest would be a second hook in `body.ts`).
- With the Sanctuary's growth look off (`sanctuary.growthLookOn` 0) no line is read, so a grown partner shows Court.
- Not a relaxed test: `kaelorLine.test.ts` pins the shipped default at 1 with this measurement (it pinned 0 while unmeasured).
- Pictures: `scripts/probes/models-k/gallery.sh` (sheets) and `grid.sh` (the 3 x 4 grids), before / after / with lane C's knobs.

**What is left.** The creature art (the loader waits for it; `art.partnersV2` turns on with the first file that passes the gate, after
the `sanctuary` row's own sweep); the loader wired into the Sanctuary, the road and the Coast (one call each); the look passes that pick bodies by
their skeleton were not measured on a real creature file (the ink is skipped by tag; the rim and ramp apply); Chapters 6 and 7 for Sand and Tide; the names stay [PLACEHOLDER].

## rewards-b — player upgrades and goals, the Training Kit and the Lab Credits closet, lifts (lane/rewards-b, 2026-12-22)

Owner 2026-12-17 "Rewards, upgrades, fitness tie in": rewards plan bundles L3 (R6, R7, R17), L5 (R12, R13, R28, rw3) and L6 (R18,
R25, rw6). Every piece has its own switch in `lib/rewards/switches.ts` (`feel()` on the server returns the default, so a device
override never pays). A switch ships 1 only where its proof passed.

| Knob | Ships | What it does | Proof |
|---|---|---|---|
| `rewards.hoopsTrainDay` | **1** | A training day pays 3 hoops upgrade points, folded with the games on the same cursor and INSIDE the 10 a UTC day. It also files the day's tick when `rewards.trainDayXp` is off (no XP then). | `hoopsTrainDay.test.ts` (the old fold bit for bit with no ticks, over 200 random histories; 10/day with games + training); `rewards-b-pg.ts`: 4 wins + a training day = 10 (never 13), 8 concurrent training writes file one tick, 8 concurrent visits pay it once |
| `rewards.goalTrain` | **1** | On 2 or 3 days a week (seeded by the UTC week) the third daily goal is "Train today"; a play goal and a win goal always stay. It pays 100 season XP once, like any goal. | `daily-goals-train.test.ts` (60 weeks of rotation; identical draw on other days and when off); `rewards-b-pg.ts`: 8 concurrent claims pay once, the day reads it done |
| `rewards.scanOnlyRaises` | **0** | rw5: a scan can only raise a creator ceiling, never put it under the no-scan cap. Built for the lane that turns it on. | `ceilings-scan.test.ts`: at 0 every rated row × 19 axis values is bit for bit the old formula, and the hoops ceilings too |
| `rewards.trainingKit` | **1** | Earned-only looks at 1, 2, 4 and 8 training weeks (3 Pacific training days in a Monday week). Granted on a training write and on the Lifted board's read. | `trainingKit.test.ts` (one grant per week key); `rewards-b-pg.ts`: 8 concurrent settles grant each rung once; a teen's Mirror rows never count, an opted-in adult's do (control) |
| `rewards.masteryBadges` | **0** | One profile badge per mastery tier reached, per mode (display only). Waits for the owner to see it. | `badges.test.ts` |
| `rewards.cardFrame` | **0** | R28: the card frame steps with training weeks, a measured gain and the mastery tier. Pure, not wired: waits on world spec #12. | `badges.test.ts` |
| `rewards.lcCloset` | **1** | rw3: a closet shelf of four looks bought with Lab Credits only, one charge per look per account. | `lcCloset.test.ts` (no earned-only or shelf look in the coin list, a coin SKU, a coin pack, a shard pack or a shop card); `rewards-b-pg.ts`: 8 concurrent buys charge once, too few Lab Credits charges nothing, a kit look is not for sale |
| `rewards.lift` | **1** | The profile's Lifted board: friends who finished week one (verified adults only), squad training days, client training weeks. Counts only; nothing pays. | `lift.test.ts`; `rewards-b-pg.ts`: a teen's referral rows are never queried (an adult read does query them, the control) |
| `rewards.liftPublicCoach` | **1** (was 0) | rw6: a coach's opt-in "Clients lifted" line on the public coach page, verified-adult clients only. On since the owner approved the privacy sentence (2026-12-22); each coach is off until they turn it on. | `lift.test.ts`: null at 0, without the opt-in and for a teen coach; youth clients never counted |
| `rewards.shipSlot` | **0** | R25: the ship's hull, engine and wings tiers written to the story save flags (data only; R26 flight is not built). | `lift.test.ts`: tiers never go down |

Evidence: `/tmp/claude-0/s/588657014458/scratchpad/rewards-b/evidence/rewards-b-pg.{json,log}` (28/28, on a throwaway Postgres 16
cluster: `scripts/probes/rewards-a/pg.sh`, port 3951 inside a gate hold).

No new table: the train goal and the coach opt-in are zero-delta ledger rows under unique keys; the closet's charge is an `applyLc`
spend under `lc-closet:<itemId>:<userId>`; looks are `OwnedWearable` rows; ticks are rewards-a's `TRAINING_DAY` rows.

Tests changed (named here so nobody has to find them in the diff):
- `lib/goals/daily-goals-db.test.ts`: it pins 2026-10-06, which the rotation makes a train day; it now runs with
  `rewards.goalTrain` at 0, its assertions unchanged (the switch-on reader has its own tests).
- `lib/training-day/server.test.ts`: "both switches off" also turns off `rewards.hoopsTrainDay`, the third switch that files the
  tick; two tests added (the tick without XP, and afterTraining never failing the write).
- `lib/lcNoOnRamp.guard.test.ts`: `lib/rewards/rewardsBDeps.ts` added to the reviewed applyLc callers (a Lab Credits spend only).
- `lib/feel-panel/knobs.test.ts`: the rewards group pattern gains `upgrades`, `closet` and `lift`.

Flags:
- A FEL program session now records the training day (in `app/api/signature-programs/[id]/route.ts`, around the session's own
  reward): a tick with 0 XP (the program pays its own 20), so the hoops points, the train goal and the kit see program days.
- The movement screen does not call the training-day write, so it moves the kit only on the next read of the Lifted board.
- `assumption:` closet prices 150, 200, 300 and 500 Lab Credits.
- `assumption:` 2 or 3 train days a week; squad days over 35 days; client weeks over 52 weeks; the card frame's steps.
- `[PLACEHOLDER]` names on the eight new looks; `[OWNER COPY]` in `components/lift/coach-lifted-optin.tsx`.

## grade-rig — the Performance Grade proved mode by mode on played rig runs (group "Performance grade", lane/grade-rig, 2026-12-22)

Owner 2026-12-17: the grade covers every mode. perf-grade proved the 1v1 and the 3v3; this lane plays each other mode through a rig,
reads the grade the real game's end stats give, and turns a mode's switch on only where it holds: a good player B or better, a
passive one D or worse, the card inside the screen in both orientations, and the phone row unmoved. A mode that cannot be proven
ships 0 with the reason. The fights stay with lane/combat-hud.

**The rig** (`scripts/probes/grade-rig/`): the real route loader in `PlayLayout` (so the real `GameShell`, its end screen and the grade
card in its side-card slot, fed the way GameShell feeds it), built as a static site (`build.mjs`, esbuild, the game-hud rig's stubs).
`drive.mjs` plays one seeded game in Chromium at 390×844 (the phone, isMobile, touch) on a virtual clock (1/60 s a frame, seeded
`Math.random`, virtual timers and `Date`; draws are no-ops, so the canvas in the pictures is black), with a page bot
(`bots.page.js`) that reads only what the mode already shows a probe (`scene.metadata`'s read-only seams, the harness's
`__FEL_QA__.rawHud()`, the meshes) and plays through the mode's own input bus. At the end it records what GameShell posted, the grade,
and the card's rectangle in portrait and in landscape 844×390 (and after scrolling it into view), with pictures. `run.sh` runs a hold;
every run went through `gate-run.sh`.

**Phone rows.** The per-mode switch is read in one place in play (GameShell's end-screen side cards; the hoops chips read their own),
so the scene cannot see it. Measured anyway: the same seeded game with `perf.grade` 0 and the mode's switch 1, `?perf=off`, at frame 900
and the worst frame of frames 1-905 (draws, active meshes, skinned bodies, particles; texture MB as PerfMonitor counts it). Where a
number differs between the two it is the asset loader's real-time arrival landing on a different virtual frame (the threePoint pair:
meshes 459 / 470 at the same frame), not the switch.

### Group 1, hoops and courts: `perf.gradeThreePoint`, `perf.gradeDunkContest`, `perf.gradeDunkduel` 0 → **1** (rig-proved)

| Run | Posted | Grade |
|---|---|---|
| threePoint, page bot good, seed 7 | 30-17 win, 1st | A+ (100): rack 1.00, streak 1.00 (best 25), head to head 1.00 |
| threePoint, poor, seed 11 | 14-22, 5th | F (37.9) |
| threePoint, nobody playing | 0-22, 6th | F (0) |
| dunkContest, good (a trick in the rise, the slam on the beat), seed 7 | 167-129 win, 4 of 4 made, best chain 2 | B+ (83.3) |
| dunkContest, good without tricks, seed 7 | 75-76 loss, 2 of 2 made, chain 0 | C (64.6) |
| dunkContest, poor (slam 0.1-0.3 s late), seed 11 | 42-71, 0 of 2 | F (0) |
| dunkContest, runs only (no trick, no slam) | 42-61, 0 of 2 | F (5.6) |
| dunkContest, nobody playing | the night waits at the line for the run: no end, no card | none |
| dunkduel, P1 good / P2 poor, seed 7 | 83-0 | A+ (100) |
| dunkduel, P1 poor / P2 good, seed 11 | 0-79 | F (0) |
| dunkduel, both only run | 0-0 (three dunk-off rounds) | F (39.1) |

The card sits inside the screen on every run: portrait 390×844 at x 36, 319 wide (y 320-419 at open, partly under the sticky Play
again bar until scrolled; y 200-212 scrolled), landscape 844×390 at x 404-406, 351-378 wide (the end screen keeps its scroll on the
turn; scrolled into view y 31-73), no sideways overflow; the grade card is the first side card.

Phone rows, grade off → on (frame 900 | worst of frames 1-905), budget row in brackets:

| Mode, view | draws | active meshes | skinned bodies (worst) | particles | texture MB |
|---|---|---|---|---|---|
| threepoint portrait [264 / 103 / 10 / 18 / 173] | 96 → 87 \| 188 → 179 | 48 → 48 \| 90 → 82 | 9 → 9 | 0 → 0 \| 21 → 21 | 162 → 162 |
| threepoint landscape | 186 → 177 \| 247 → 248 | 80 → 92 \| 106 → 113 | 12 → 12 | 0 → 0 \| 21 → 21 | 162 → 162 |
| dunk portrait [155 / 81 / 9 / 12 / 220] | 91 → 92 \| 127 → 128 | 55 → 55 \| 61 → 62 | 10 → 10 | 4 → 4 \| 12 → 12 | 203 → 203 |
| dunk landscape | 123 → 123 \| 174 → 174 | 74 → 74 \| 79 → 79 | 11 → 11 | 4 → 4 \| 12 → 12 | 203 → 203 |
| dunkduel portrait [172 / 100 / 9 / 10 / 219] | 103 → 103 \| 131 → 131 | 63 → 62 \| 64 → 64 | 10 → 10 | 7 → 7 \| 78 → 78 | 183 → 183 |
| dunkduel landscape | 144 → 144 \| 186 → 189 | 83 → 83 \| 84 → 84 | 11 → 11 | 7 → 7 \| 78 → 78 | 183 → 183 |

No row moved with the switch and no limit changed. **Finding (not this lane's, not changed):** on this rig's profile (1× pixels, no
CPU throttle, the page bot's play, not the sweep's fake pad) some worst frames sit over their row with the grade off as much as on:
threePoint particles 21 (row 18) and, in landscape, 106-113 active meshes (103) and 12 skinned bodies (10); the dunk contest's skinned
bodies 10-11 (9); the dunk duel's particles 78 (10, the landing bursts). The rows were measured portrait-only by
`scripts/probes/_perf-sweep.mts`; a re-sweep there is the place to judge them.

Flags:
- Labels: "Against the field" and "Against the rival" → **"Head to head"** in threePoint, dunkContest and dunkduel: the card's label
  column (7.5em) cut them to "Against the ri…" on the phone in both orientations (seen in the rig's pictures).
- `assumption:` the dunk duel's card grades P1 (the device's first player), as the stats the duel posts are P1's; P2's night is the
  rival's column.
- `assumption:` a passive dunker is one who holds the run each turn and does nothing in the air: with no run at all the contest never
  ends, so there is no card to read.
- No recipe number changed for this group: every reading above held as calibrated.

Evidence: `/tmp/claude-0/s/588657014458/scratchpad/grade-rig/evidence/` (`<mode>-<run>-end-<portrait|landscape>-<top|card>.jpg`; the
run records beside them as `<mode>-<run>.json`).

### Group 2, racquet and field: `perf.gradeTennis`, `perf.gradeVolleyball`, `perf.gradeTiebreak`, `perf.gradeGolf`, `perf.gradeDerby`, `perf.gradeBaseball` 0 → **1**; `perf.gradeSoccer`, `perf.gradeFootball` stay **0** (grade-rig, 2026-12-22)

| Run | Posted | Grade |
|---|---|---|
| tennis, good (a swing 10-50 ms early, feet to the ball), seed 7 | won on the rackets (their third racket broke), 1 game to 0 | A+ (100): points 1, best streak 1, court skills 1 |
| tennis, poor (0.2-0.55 s early), seed 11 | 0-6 | F (25) |
| tennis, nobody playing | 1-6 | F (12.5) |
| volleyball, good, seed 7 | 25-0 | A+ (100) |
| volleyball, poor, seed 11 | 2-25 | F (0) |
| volleyball, nobody playing | 0-25 | F (0) |
| tiebreak (/play/tiebreak, the tennis court's tiebreak), good, seed 7 | 7-2, best streak 5 | A+ (100) |
| tiebreak, poor, seed 11 | 0-7 | F (0) |
| tiebreak, nobody playing | 0-7 | F (0) |
| golf, good (power and accuracy within 0.02), seed 7, twice | 5 under par, 5 holes | A+ (100) |
| golf, poor (power off 0.15-0.35, accuracy off 0.12-0.25), seed 11 | 3 over par, no pick-ups | B+ (82) on the old ramp; C+ (68) on the new one (below) |
| golf, nobody aiming (A pressed every 0.7 s) | 28 over, 4 pick-ups | F (0) |
| home run derby, good (contact within ±20 ms, reticle on the pitch), seed 7 | 1226 | A+ (100) |
| derby, poor (±80-200 ms), seed 11 | 100 | F (7) |
| derby, nobody swinging | 0 | F (7) |
| baseball, good, seed 7 | 26-0 | A+ (100) |
| baseball, poor, seed 11 | 0-0 | F (10.2) |
| baseball, nobody swinging | 0-0 | F (0) |

Every card sat inside the screen in both orientations (scrolled into view; no sideways overflow), first among the side cards, no page
errors.

Phone rows, grade off → on, worst frame of frames 1-905 (draws / active meshes / skinned / particles; texture MB the same on and off):
tennis portrait 124 → 124 / 58 → 58 / 6 → 6 / 30 → 30 (58 MB), landscape 132 → 132 / 64 → 64 / 6 / 30; volleyball portrait 204 → 204 /
73 → 73 / 8 / 64 → 64 (125 MB), landscape 220 → 220 / 89 → 89 / 8 / 64; tiebreak portrait 206 → 194 / 57 → 57 / 6 / 30 (58 MB),
landscape 131 → 131 / 63 → 63 / 6 / 30; golf portrait 151 → 151 / 96 → 89 / 9 / 41 → 41 (103 MB), landscape 173 → 173 / 109 → 109 / 9 /
47 → 42; derby portrait 223 → 224 / 115 → 108 / 10 / 130 → 10 (151 MB), landscape 338 → 338 / 129 → 129 / 14 / 10 → 10; baseball
portrait 186 → 186 / 68 → 68 / 6 / 0 (101 MB), landscape 276 → 211 / 93 → 93 / 6 / 0. Where off and on differ it is the run, not the
switch (a second off run of the same game differs as much: golf portrait 93 / 96 active meshes; derby's 130 particles were a homer's
burst landing inside the window on one run). No limit changed.

**Findings (not this lane's; grade off as much as on, not changed):** on the rig's profile golf's worst particles 41-47 (row 0) and
landscape active meshes 109 (93); derby particles 10-130 (0) and landscape skinned 14 (12); volleyball particles 64 (46); landscape
baseball draws 211-276 (214). The `tiebreak` row (88 / 38 / 3 / 63 / 12) is under what the routed /play/tiebreak draws (131-206 / 57-63 /
6 / 58 MB / 30 particles): that row reads like the old unrouted TiebreakMode, and the page has been the tennis court since the
TENNIS-TIEBREAK-FOLD. A re-sweep in `scripts/probes/_perf-sweep.mts` is the place to judge these.

Recipe fixes (flagged):
- **Tiebreak read nothing.** The page posts the net sports' shape (`theirs`, `streak`), never the `myPts` / `aiPts` / `bestRally` the
  recipe asked for, so a played tiebreak had no grade at all. It now reads points 60 (the same ramp) and the best run of points 40 in place
  of the rally length the mode does not keep; the old shape still reads as before.
- **Best streak.** NetSportMode posts `streak` as the run standing at the END (0 after a lost last point), and the recipe called it the
  best. The mode now hands the grade its best run through the live tally (`perfBestStreak`, `lib/performance-grade/live.ts`, the 1v1's
  pattern; a five-line commented hook in `NetSportMode.ts`, never posted); without it the part says "N points in a row at the end".
- **The racket end.** Tennis also ends when a third racket breaks, and that end posts `rackets` and the player's games only, so a racket
  loss with 2 games read "2 to 0" and full points. The points part reads the result on that end (won 1, lost 0).
- **Golf, TUNED** the scoring ramp per hole from (+2 → 0) to (+1.5 → −0.4): a poor round 3 over on 5 holes read B+ (82), one step
  under a 5-under round. Now 3 over reads C+ (68), level par A- (87), 5 under A+. The calibration bot's good round moved with the evidence
  (5 holes, a birdie on half of them; it was 9 holes around par), and still grades B or better on all 24 seeds (lowest 81).
- Wording: golf "-5 over 5 holes" → "5 under par, 5 holes"; "Course management" → "Clean holes" and derby's "Against the rival" →
  "Head to head" (the card cut both).

**Ships 0:**
- **Soccer (penalties).** The page waits for a kick with nobody playing (no end, no card), and the rig's keeper cannot read the
  kicker's run-up tell without a probe seam, so a good run keeps at coin-flip odds: the good kicker scored 1 of 4 into a keeper who read
  three (F 21.8 at 1-3). Not proved. Seen on the way: a kick left in the middle is never read (the keeper's read takes a side), so the poor
  bot, which never aimed, scored 6 and won 6-5 (F 40 on its keeping).
- **Football.** The prod page has no read of the defence for a bot (the `football` seam is dev-only), and the blind runner landed no
  evades (two touchdowns, F 5). The recipe also reads `yards` as the run's total, but the mode posts the last play's yards (reset each
  drive; 9 on a run whose best drive was 43): a finding for whoever proves football, not changed here.

### Group 3, movement: `perf.gradeSprint`, `perf.gradeBigAir`, `perf.gradeAeroAces` 0 → **1**; freerun, skateboarding, snowboarding, surfing and Velocity Kart stay **0** (grade-rig, 2026-12-22)

| Run | Posted | Grade |
|---|---|---|
| sprint, good (off the gun in 0.19-0.23 s, strides 200 ± 12 ms, the dip), seed 7 | won | A (94.2): time 1, rhythm 1, start 0.77 |
| sprint, poor (late start, 260 ± 70 ms strides, same-foot slips), seed 11 | did not finish | F (0) |
| sprint, nobody running | did not finish | F (40) |
| big air, good (the run to launch speed, the spin planted at its size, the stick before touchdown), seed 7 | 2400, a stuck landing, best jump 8.5 | A+ (100) |
| big air, poor (a slow run, a random plant, no stick), seed 11 | 1193, a clean landing, best jump 7 | B (75) |
| big air, nobody playing | 0 | F (16.7) |
| Aero Aces, good (the line, a roll on the straights), seed 7 | 1st of 8, 44 stunts, 2 hits | A- (87.5) |
| Aero Aces, good without stunts, seed 7 | 1st of 8, 1 hit | B- (73.8) |
| Aero Aces, poor (half gas, a weave), seed 11 | 3rd | C (63.8) |
| Aero Aces, nobody flying | last | F (25) |

Cards inside the screen both ways, first side card, no page errors. Phone rows, grade off → on, worst of frames 1-905: sprint portrait
85 → 102 draws (frame 900: 51 → 51) / 33 → 33 / 6 → 6 / 99 → 99 particles, landscape 89 → 89 / 37 → 37 / 6 / 99 → 106; big air portrait
213 → 213 / 94 → 94 / 11 → 11 / 434 → 434 (106 MB), landscape 258 → 258 / 97 → 97 / 11 / 429 → 429; Aero Aces portrait 110 → 110 / 64 → 64 /
3 / 136 → 136 (64 MB), landscape 118 → 118 / 87 → 87 / 3 / 136. No limit changed. **Findings (grade off as much as on):** sprint
particles 99-106 (row 39); big air particles 429-434 (374) and skinned 11 (2) and landscape draws 258 (214); Aero Aces particles 136 (0)
and landscape active meshes 87 (69).

Flags:
- assumption: big air reads the best jump of five (as its recipe always did), so a poor run with one lucky clean landing reads B (75);
  the good line and the passive line both hold, so it is not changed here. Worth a look if the owner wants a poor run lower.
- assumption: a "nobody playing" sprint reads F (40) - Rhythm is full marks for no stumbles. Still under the passive line.

**Ships 0** (the rig's bots could not prove a B; nothing loosened to make them pass):
- **Snowboarding.** The bot that hits every gate lands one trick at most (B- 72.9 on seeds 7 and 9; a first cut with a full tuck missed
  14 of 30 gates, D 48.9). The weaving poor bot hit all 30 gates with no tricks (C+ 68.8), so the line is not the issue; a good bot needs
  to fit tricks between gates.
- **Freerun.** The generic rider bailed 11 times (C- 55). Finding: the recipe reads `tricks` as a count (full marks at 8) but the mode
  posts its banked trick POINTS there (`S.combo.banked`, 9218 on that run), so the tricks part is full on any run that banks anything.
- **Skateboarding.** The generic rider hit 3 of 9 goals (C+ 69.2).
- **Surfing.** The generic rider never pumped or found a barrel (C 60 good, F poor and nobody).
- **Velocity Kart.** The rig's driver finished last (3 gates in 151 s, F 42.9). Finding: a parked kart reads full marks on "Racing line"
  (0 s off the track).

### Group 4, party and rhythm: `perf.gradeWhoSceneIt` 0 → **1**; carnival, Brain Brawl, dance and music stay **0** (grade-rig, 2026-12-22)

| Run | Posted | Grade |
|---|---|---|
| Who Scene It, good (the right card 90 % of the time, in 0.8-1.4 s), seed 7 | 6 of 8 right, best streak 5, 4 categories | A (90) |
| Who Scene It, poor (40 % right, 2.5-4.5 s), seed 11 | 4 of 8 right, best streak 3 | D (52.5) |
| Who Scene It, nobody answering | the question waits (550 s, nothing posted): no card | none |
| Brain Brawl, good, seed 7 | 5 categories to the CPU's 0, 847 to 289, 2 strikes | C+ (69.4) |
| Brain Brawl, poor, seed 11 | 4 to 1, 720 to 460, 3 strikes | C (60.8) |
| Brain Brawl, nobody answering | 0 | F (0) |

Who Scene It's cards sat inside the screen both ways, first side card, no page errors. Phone rows, grade off → on, worst of frames
1-905: portrait 112 → 99 draws / 56 → 57 active meshes / 8 → 8 skinned / 66 → 66 particles, landscape 121 → 162 / 75 → 70 / 8 → 6 / 66 → 66;
texture 220-293 MB on every run, off and on. This page streams its scene pictures in real time, so the frame-900 picture differs run to
run (320-560 meshes loaded at frame 900 across the four runs); the switch is read only by the end screen. **Findings (off as much as on):**
draws 99-162 (row 80), active meshes 56-75 (33), skinned 6-8 (3), particles 66 (0), texture 220-293 MB (183). Brain Brawl's runs: draws
up to 306 (370), skinned 17 (16) in landscape, particles 60 (34).

`assumption:` Who Scene It's passive line is the poor bot (D 52.5): with nobody answering the question waits and no card is shown.

**Ships 0:**
- **Brain Brawl.** The recipe does not separate a 90 %-right player from a 40 % one on the real game (C+ 69.4 vs C 60.8): a game against
  the CPU posts `players: 1`, so it reads as solo (claims full at 4, the score against a fixed 2000, strikes), and both bots claimed 4-5.
  Not tuned on two runs; a recalibration wants more played games. Its "Categories claimed" label is also cut on the phone.
- **Carnival.** Six timed mini-events, each with its own controls: no rig bot was written, so it was not played.
- **Dance.** The song runs on the audio clock (`SongClock`, the AudioContext), which the rig's virtual clock does not drive; not played.
- **Music.** The Studio's PERFORM screen; no rig bot, not played.

### models-k → coordinator change (2026-12-22)
- `art.kaelorLine` **1 → 0** (coordinator). The `sanctuary` row holds in every finish (above), but on the evidence sheets
  (`grid-kgarden-*`, `sheet-kgarden-*`) the wings read as thin yellow sticks rather than membrane wings. Off until the frame
  reads as Kaelor and the owner has seen it; the measurement above stands for when it turns on.

## rewards-c — your partner trains with you, a training day charges the story (lane/rewards-c, 2026-12-22)

Owner 2026-12-17 "Rewards, upgrades, fitness tie in", yes to rw1 (the training loop): rewards plan bundle L2 (R4, R5, R30), the last
rewards bundle. Two switches in `lib/rewards/switches.ts` (the plan's names `sanctuary.trainDayOn` and `story.trainDayCharge` became
`rewards.*` rows, as every rewards switch is). Both also need the server env `TRAINING_DAYS_ENABLED` (the owner's): without it
`GET /api/training-days` answers 404 and nothing happens, the phone's days included.

| Knob | Ships | What it does | Proof |
|---|---|---|---|
| `rewards.trainDayPartner` | **1** | R4 + R30. On a Sanctuary visit every training day not yet credited (today and the 2 days before) gives your partner 4 training XP and 1 bond, leaning by the kind trained (jump and strength → power, form and mobility → agility, conditioning → speed; a species without that family grows through its own first one), INSIDE care's 7 XP and 2 bond a UTC day (the same counters, through growth.ts's own careTrain / careBond). Hearts burst over the partner and a "{name} trained with you" line shows for 4 s. R30: a teen's phone-only FEL program sessions (`fel.signature.v1`) count, read on the phone and never sent. | `lib/sanctuary/trainDay.test.ts`, the headless sim: 3 species × 120 random days of visits, missed days, up to 3 visits a day and any care: never more than 7 XP or 2 bond a day; train only reaches stage 1 on day 7, care + train on day 4, the same day as care alone; a visit writes only the partner and `sanctuary.*` flags. `lib/rewards/trainDayClient.test.ts`: phone days one a day, a GET with no body, the phone store never written, nothing when the route does not answer. |
| `rewards.trainDayCharge` | **1** | R5. The first Open Run session on a training day starts with 1 special charged and 60 Adventure training XP (the kind's attributes, the Mirror's rows), once a Pacific day (`train.charge` in the save's flags). Booked on the Mirror's own session ledger, so the Mirror and the charge together stay inside 3 specials and 300 XP. Story only: `grantTraining` is called from the story's load and nowhere else. | `lib/babylon/adventure/stats/trainDay.test.ts`: special full and 60 XP on the first step, Mirror setting off; nothing on a day without training or twice a day; Mirror first then charge, and charge first then Mirror, both end at 300 XP and ≤ 3 specials. |

Evidence: `/tmp/claude-0/s/588657014458/scratchpad/rewards-c/evidence/` (the sim's day-by-day table and the test logs).

New numbers (no tuned number changed): 4 XP and 1 bond a training day, 3 days looked back, 1 special and 60 XP a training day's first
story session, the line's 4 s. `growth.ts` and `body.ts` are untouched (models-k's area).

Flags:
- `assumption:` "up to 3 days back" = today and the 2 days before; days credited on one visit share that visit's 7 / 2 (what does not
  fit is not carried over), so a missed visit is caught up only as far as one day's cap. The caps are the owner's (2026-12-01).
- `assumption:` strength (a coach's or a FEL program session) leans to power; the training kinds are rewards-a's.
- `assumption:` the phone's FEL program days count only where the route answers (the loop is on only where the owner turned it on).
- The story's charge goes through the `xp` event as source `mirror` (the Mirror's path), so the Mirror's session readout includes it.
- The "trained with you" heart is a hearts burst and a line; it does not add a care heart (affinity), which would be a new allowance.

## lane/models-p (2026-12-22): the people (docs/MODELS-PASS-AUDIT.md phases 6 and 7)

| Knob | Ships | What 1 does | What 0 does |
|---|---|---|---|
| `art.sharedSkinGuard` | **1** | a body part the engine moves to CPU skinning takes its own copy of its geometry first | as before: the posed shape leaks into the next spawn of that body file |
| `perf.autoLodRows` | 0 | the LOD rule of `perf.autoLod` runs on the phone in the modes listed in `AUTO_LOD_ROWS` (`lib/babylon/core/autoLod.ts`) | only `perf.autoLod` decides, as before |

**F11, the kit hair floating above the head on a later spawn (fixed, `art.sharedSkinGuard` 1).** Measured on the gallery rig
(`scripts/probes/models-p/rig.mts JOB=f11`, `diag.ts`): a spawned body shares its geometry with the scene's cached container. When a
body is switched to CPU skinning (on the rig by our own `SkinningGuard`, which logged "SKINNING STALL ... Forcing CPU skinning for
this character" 45 drawn frames after the spawn; the engine's shader-compile fallback does the same), the CPU skinning writes the
posed positions into the geometry, which is the container's. The next spawn of the file read them as its rest shape; the kit's parts are quantized (the
dequantization sits in the inverse bind matrices), so the buzz cut came out as a 2 cm sliver at 1.81-1.83 m over a head at 1.54 m.
On the rig it struck whichever spawn followed the fallback (the third of three, or the second), and only with `art.faceRig` on
(with the face rig off, three spawns were clean). The guard copies the geometry before the first CPU skinning; a part on GPU skinning
is never touched. Pinned by `scripts/kit-respawn-tests.ts` (NullEngine: spawn, force the fallback on the hair, dispose, spawn: the
hair sits on the head; a control with the guard at 0 must reproduce the float, and does: 1.814-1.838 m over 1.540 m).

### models-p, phase 6: `perf.autoLod` row by row (`perf.autoLodRows`), and the Dunk's onlookers (`perf.crowdPhoneCastNow`)

| Knob | Ships | What 1 does | What 0 does |
|---|---|---|---|
| `perf.autoLodRows` | **0** | the LOD rule of `perf.autoLod` (you wear LOD1, every other body LOD2) runs on the phone in `onevone`, `threevthree`, `dunkduel`, `threepoint` and `volleyball` (`AUTO_LOD_ROWS`) | only `perf.autoLod` (0) decides: every phone body loads as before |
| `perf.crowdPhoneCastNow` | 0 | a phone onlooker is taken out of the sun's shadow map when it lands and held out at every distance check, whatever it is made of by then | as before: out at the first check only |

**Why the 1v1 row's draws rose 101 → 110 (art pass, `perf.autoLod` 1).** Not reproduced on today's tree: the 1v1 row reads the same
with the LOD files on and off (below). The skinned meshes drawn per frame are the same with the knob off and on (10 upright, 12 sideways on
1v1), and the LOD files carry the same parts and materials as the files they replace, so the body merge joins them the same way. The bodies'
own draws did not rise. The rise the art pass saw came before the body-merge and shadow-join fixes that have landed since (assumption:
it was not re-run on the old tree). What still rose was on the Dunk: **+2 to +5 shadow draws** with the LOD files on. The probe's caster
list, the body merge's per-group verdicts and the shadow cache's moving casters (`scripts/probes/models-p/sweep.mts`) name it: an
**onlooker's merged body casting into the phone shadow map**, two draws each. On the phone the crowd never casts (`CrowdLod.ts`), but
that rule ran once, at the first distance check, on the parts the body had when it landed. A body the body merge joined while its parts
were in the map (put there by the light rig's late judgement, or a re-fitted garment) cast for good. It is a load-timing race and
it happens **without the LOD files too**: one of the three Dunk landscape runs at knob 0 read 7 shadow draws, an onlooker
casting. `perf.crowdPhoneCastNow` holds the rule at every check, on every skinned mesh the body has by then (its parts, the merged mesh,
the merged mesh's shadow stand-in). With it on, the Dunk reads 6 shadow draws every time, LOD files on or off.

**The rows** (worst frame of the run, draws / active meshes / texture MB on the GPU; `scripts/probes/models-p/rows.sh` with
`SWEEP=scripts/probes/models-p/sweep.mts`: the static zone page, 390×844 and 844×390 at DPR 3, mobile tier, SwiftShader, 4× CPU throttle,
RASTER 4, SEED 7, 6 game s, `?perf=off`; one run a side unless noted; FEL Look at its defaults, all on):

| Row (budget draws / meshes / MB) | Orientation | Knob 0 | LOD files on | Verdict |
|---|---|---|---|---|
| `onevone` (126 / 69 / 156) | upright | 86 / 45 / 134 | 86 / 45 / 93 | holds; −41 MB |
| | sideways (2 runs) | 97 / 52 / 134 · 98 / 53 / 134 | 97 / 53 / 93 · 97 / 53 / 93 | holds (the 52/53 is a court scuff decal stamped or not by the play, in both states); −41 MB |
| `threevthree` (208 / 98 / 174) | upright | 186 / 72 / 170 | 186 / 72 / 97 | holds; −73 MB |
| | sideways | 187 / 73 / 170 | 187 / 73 / 97 | holds; −73 MB |
| `dunkduel` (172 / 100 / 219) | upright | 103 / 61 / 183 | 103 / 61 / 117 | holds; −66 MB |
| | sideways | 143 / 83 / 183 | 143 / 83 / 117 | holds; −66 MB |
| `threepoint` (264 / 103 / 173) | upright | 146 / 67 / 162 | 146 / 67 / 96 | holds; −66 MB |
| | sideways | 236 / 97 / 162 | 236 / 97 / 96 | holds; −66 MB |
| `volleyball` (242 / 92 / 147) | upright | 175 / 68 / 125 | 175 / 68 / 84 | holds; −41 MB (`IDLE_REAL_MS=3000`: without it the static page never left loading, both states) |
| | sideways | 217 / 86 / 125 | 217 / 86 / 84 | holds; −41 MB |
| `dunk` (155 / 81 / 220) | upright (4 runs) | 81 / 57 / 203 | 83, 83, 83, 86 / 57 / 131 | **rises** (+2 to +5 shadow draws: the onlookers above) |
| | sideways (2 runs) | 131, 130 / 76 / 203 | 141, 133 / 76 / 131 | **rises** |
| `dunk`, `perf.crowdPhoneCastNow` 1 | upright | 81 / 57 / 203 | 81 / 57 / 131 | holds; −72 MB |
| | sideways | 130 / 76 / 203 | 131 / 76 / 131 (knob 0 in the same hold: 131) | holds; −72 MB |
| `football` (221 / 62 / 232) | upright | 240 / 84 / 137 | 196 / 87 / 73 | meshes +3 in one run (the play differs with the load); not listed |
| | sideways | 283 / 117 / 137 | 283 / 117 / 73 | holds |

So `AUTO_LOD_ROWS` lists the five modes that hold in both orientations. **`dunk` is not listed:** it holds only with
`perf.crowdPhoneCastNow` at 1, and that knob reaches every phone mode with onlookers (the karate dojos, dance, the skate, surf and
snow worlds, the kart track, the arenas). Those rows were not re-measured here. It can only take a crowd body's shadow draws away, but
the bar wants them measured. **`football` is not listed** (one run, +3 meshes upright). **Finding, not changed:** on this sweep the
football frame is over its row with the knob at 0 (worst 240 / 283 draws and 84 / 117 active meshes against a 221 / 62 budget; the row's
measured numbers are 184 / 51).

**The face at the court camera** (the bar's PSNR to desktop, lane/phone-ktx2's method: `scripts/probes/phone-ktx2/closeup.mjs`, the
real 1v1 on the phone profile, the game camera parked in front of the player's head, each file's maps put on the same frozen frame):
PSNR against the desktop file's maps, face / head-and-shoulders. At 0.9 m: today's phone file 52.57 / 53.75 dB, the LOD1 file
**56.10 / 57.97 dB**. At 3.5 m: 47.44 / 49.39 against **51.59 / 53.66**. Detail energy is the same for all three. The LOD1 file's maps are closer
to desktop than today's. The probe's own control (today's file swapped back in against the frame as loaded) is not identical (55.9 / 57.8 dB at 0.9 m,
51.3 / 53.3 at 3.5 m). The swap itself moves some pixels, so these numbers are a comparison between files, not proof. The skin
map is the skin library's in all three (`light-male-2048.ktx2`): the files differ in the eyes and the hair. Sheet:
`autolod-face-today-lod1-ref.jpg` in this lane's evidence. `assumption:` the LOD1 file's geometry (fewer triangles) is not in this
comparison: the probe swaps maps, not meshes. The play-distance pictures are `autolod-<mode>-<profile>-lod0-lod1.jpg`.

**Why `perf.autoLodRows` ships 0 although its rows hold.** The bar also wants the pictures tile for tile, before beside after, at
play distance and close up, on both profiles. The frozen-frame shots (`scripts/probes/models-p/shots.mts`, SHOT_AT 3, the phone
profile at full resolution) take about 5 minutes per mode and side on this box. One hold shot 3v3 and 1v1 upright, off and on:
- **3v3** (`autolod-threevthree-portrait-lod0-lod1.jpg`): the same play in both, and the bodies match at play distance and close up.
  The LOD2 rivals and your LOD1 body cannot be told from today's.
- **1v1** (`autolod-onevone-portrait-lod0-lod1.jpg`): the LOD files load faster, so the play at the frozen second is a different moment.
  The pictures are not a tile-for-tile comparison.

What is left before it can ship 1:
- the sideways shots;
- the other three modes;
- a same-frame A/B of the LOD geometry. The face close-up above swaps maps, not meshes; a probe that puts the LOD file's geometry on the
  frozen frame, the way `autoLodDistance.ts` puts LOD3's on a far body, would give this for every mode at once.

The list path itself was checked on its own (`perf.autoLodRows` 1 with `perf.autoLod` 0, same build, same hold): `onevone` upright
85 / 44 / 133 → 86 / 45 / 93 (the +1 is the court scuff decal, stamped in this run with the knob on only) and `threepoint` upright 146 / 67 / 162
→ 146 / 67 / 96. A repeat of the 1v1 sideways row at knob 0 in a later hold read 108 / 59 / 133 (p50 96 / 52): the worst frame of
one run moves by about 10 draws between runs, still inside 126 / 69.

### models-p, `art.clothSway` on the hoops rows (stays 0)

**Found and fixed: with the knob at 1, 1v1 did not load** on the phone rig (upright and sideways: `[FEL-MODE] onevone load failed:
Cannot read properties of undefined (reading 'ClothSwayPlugin')`), and the Dunk's kit drew white (`clothsway-dunk-mobile-bug.jpg`). The identity pass clones
the garment materials, and Babylon rebuilds a clone's plugins by their registered class name. The cloth plugin was not registered, so
the clone threw, the identity was not applied, and on 1v1 the mode load failed. The fix is one line, `RegisterClass` (as `faceRig.ts`
and `eyeLife.ts` do), pinned in `clothSway.test.ts`. Knob 0 never makes the plugin, so nothing at 0 changes.
**The rows with the fix** (`art.clothSway` 1, phone rig, worst frame, draws / active meshes / texture MB; 0 is the same build's
rows from the holds before):

| Row (budget) | Orientation | 0 | 1 |
|---|---|---|---|
| `onevone` (126 / 69 / 156) | upright | 86 / 45 / 133 | 86 / 45 / 133 |
| | sideways | 97 / 52 · 98 / 53 · 108 / 59, all / 133 or 134 | 98 / 53 / 133 |
| `dunk` (155 / 81 / 220) | upright | 81 / 57 / 203 | 81 / 57 / 203 |
| | sideways | 131 · 130 / 76 / 203 | 130 / 76 / 203 |

It holds. The sway is a vertex-shader term on the garments' own draws: no draw, mesh or map is added. The picture with the fix
(`clothsway-dunk-portrait-off-on-fixed.jpg`, the Dunk upright, off beside on in the same frame) has the kit in its colours again; the hem's
movement at a frozen frame is a few pixels. The knob stays 0 because how much the cloth moves is the owner's call
(PLAN-ART-10PHASE phase 2) and because 3v3, Dunk Duel and 3-Point were not re-measured with it.

### models-p, phase 7: `crowd.forgeFront` (stays 0)

The phone rows (same build; 3-Point's 0 and 1 in one hold, the Dunk's 0 from the two holds before it), worst frame, draws / active meshes / texture MB:

| Row (budget) | Orientation | 0 | 1 |
|---|---|---|---|
| `dunk` (155 / 81 / 220) | upright | 81 / 57 / 203 | 81 / 57 / 203 |
| | sideways | 131 / 76 / 203 | 130 / 76 / 203 |
| `threepoint` (264 / 103 / 173) | upright | 146 / 67 / 162 | 146 / 67 / 162 |
| | sideways | 236 / 97 / 162 | 236 / 97 / 162 |

The rows are the same because a phone never bakes the stands' fans (`crowdStands.ts`: the mobile tier draws cards). The forge front row
can change only the desktop and TV picture, so the phone part of the bar is met by construction, and measured.
**Why it stays 0.** The desktop picture never came. With the tier forced to desktop (`?tier=desktop`), the Dunk did not reach a
frozen frame inside a hold on this box's software GL, at 960×600 or at 640×400 (both runs, off and on, were stopped at their time
limit). Without `?tier=`, a 960×600 window is read as a phone (`[FEL-TIER] mobile (auto: phone-sized viewport ...)`), so the
earlier "desktop" pictures were phone pictures. Their fans are the same off and on, which is what the rows say (no forge body loads
on a phone). Also not measured: the desktop frame's cost of four forge bodies of about 31k triangles each (desktop has no
`mobileBudget.json` row). What is left: the off/on desktop picture of the Dunk and 3-Point stands (`shots.mts JOB=stands` frames the
fan nearest the camera; `TIER=desktop` in the lane's runner) on a machine with a GPU, then the owner's look.

## fight-perf — every fight inside its phone row, the Performance Grade in four fights (group "Combat · phone", lane/fight-perf, 2026-12-23)

Owner 2026-12-17: "Let's finish everything that's specced." Every fighting mode inside its `mobileBudget.json` phone row with the bars
and supers off, then measured with them on, and the Performance Grade in the fights. **No row was raised. No feel number moved**
(damage, timing, speeds, hit-stop, camera distances, the horde's live cap `HORDE_LIVE_CAP_MOBILE` 10: `combat/fightPhone.test` holds it).
Every switch is the phone tier only; 0 = exactly as before. Constants in `lib/babylon/combat/fightPhone.ts`.

| Knob | Shipped | What it does on a phone |
|---|---|---|
| `perf.fightPhoneFx` | **1** | Showdown, Duel and Mixed Combat take a particle ceiling under their rows (20 / 30 / 0, `ParticleBudget.FIGHT_PHONE_CEILING`) with Karate VS's one-hit rule, and pinned steady streams (Showdown no petals and no aura motes, Duel petals 8 and motes 3, Mixed motes 0). A row of 0 (Mixed Combat) fires no burst at all: its hits read by the flash, the edge and the shake. **Look cut.** |
| `perf.fightPhoneSet` | **1** | The set's twin lamps and banners batched (3-Point's way), the cage ropes, rails and pads merged, the fighters, weapons and trails drawn into the cached shadow map as movers, and combatFx's aura pool kept out of it (it was re-baking every static caster). Same pixels. |
| `perf.fightPhonePlain` | **1** | Mixed Combat's onlookers wear no dealt accessories (sleeves, chains, bands). **Look cut.** |
| `perf.fightPhoneFar` | **1** | The dojo fights draw no scenery whose every copy stands past 25 m (`FIGHT_FAR_M`: the back wall line and its trees), nor the two apron stones and the two lone side trees (`FIGHT_PHONE_TRIM`). Hidden from the camera (layerMask 0), never disabled: a disabled static re-bakes the phone's shadow map. The pavilion, the pine ring, the columns, the statue and the banners stay. Not in the Duel. **Look cut.** |
| `perf.hordePhoneBodies` | 0 | The Hundred's agents and onlookers load their LOD2 body (its KTX2 maps). **Look cut.** |
| `perf.hordePhoneCrowd` | 0 | The Hundred stands no onlookers round the ring (4 bodies). **Look cut.** |
| `perf.hordePhoneSet` | 0 | The Hundred takes the three set cuts above too (batch, plain, far). |
| `combat.supersDuel` | **1** | The Duel's own gate for the shared bars and the three supers (step 2 below); 0 = the global switches. |
| `combat.supersMixedcombat` | **1** | Mixed Combat's own gate, the same. |

**The rig.** The esbuild page (`scripts/probes/depth-world/hold.sh`), `scripts/probes/_perf-sweep.mts`, 390 × 844 upright and 844 × 390
sideways, DPR 3, the mobile tier, 4× CPU, SwiftShader, `?perf=off`, seed 7, RASTER 4, 12 s, `IDLE_REAL_MS=1000`; worst frame per metric
after the first 30 frames. Two sweeps ran side by side inside one gate hold (the counts are content, not pace). Draws / active meshes /
skinned bodies / texture MB / particles; bold = over the row.

| Mode | Row | Before (all 0), upright · sideways | Shipped, worst of 3, upright · sideways |
|---|---|---|---|
| showdown | 99 / 51 / 3 / 86 / 23 | **121**/49/2/74/**52** · **127**/**53**/2/74/**61** | 96/43/2/74/20 · 99/47/2/74/20 |
| duel | 213 / 92 / 3 / 60 / 35 | 179/66/2/54/**51** · 203/**95**/2/54/**51** | 89/39/2/54/15 · 92/42/2/54/15 |
| mixedcombat | 160 / 62 / 8 / 232 / 0 | 116/57/6/102/**7** · 139/**65**/6/102/**7** | 103/51/6/102/0 · 120/56/6/102/0 |
| karate_vs | 162 / 63 / 8 / 256 / 5 | (not changed by these knobs) | 104/46/6/104/5 · 119/62/6/104/5 (one run) |
| adventure | 83 / 34 / 2 / 122 / 24 | (not changed) | 46/19/1/23/0 · 46/19/1/23/0 (one run) |
| adventure_br | 104 / 41 / 4 / 203 / 591 | (not changed) | 74/35/3/127/149 · 96/40/3/127/150 (one run) |
| karate (horde) | 185 / 72 / 16 / 98 / 24 | **294**/**92**/13/**115**/14 · **344**/**99**/13/**115**/14 | shipped as before; with every horde cut on: **260**/62/9/72/12 · **256**/69/9/72/15 |

Showdown's three shipped runs: 95 / 96 / 90 draws upright, 99 / 98 / 97 sideways. It holds, at its row with no headroom sideways.

**Step 2: the bars and the supers on** (`combat.bars2` 1, `combat.ultimates` 1, the shipped phone switches on, `PAD=supers` and
`STAGE_SUPERS=1`: the rig's pad rarely fills a meter, so the sweep stages a special, an ultimate and a finisher in turn every 2.4 s
through the super director's own seam, each landing with a heavy hit and, past a special, the slam; 5-7 supers a run). One run each:

| Mode | Row | Bars and supers on, upright · sideways | Holds? |
|---|---|---|---|
| showdown | 99 / 51 / 3 / 86 / 23 | **103**/47/2/74/22 · **106**/49/2/74/22 | no: the supers' auras, their floor pools, the slam's cracks and ring add 7-10 draws on a row met with no headroom |
| duel | 213 / 92 / 3 / 60 / 35 | 94/42/2/54/32 · 99/44/2/54/32 | yes |
| mixedcombat | 160 / 62 / 8 / 232 / 0 | 97/54/6/102/0 · 122/53/6/102/0 | yes |
| karate_vs | 162 / 63 / 8 / 256 / 5 | 110/49/6/104/**11** · 133/60/6/104/**9** | no: the super's afterimage (`cfx_ghost`) and the glitch pool are not under the one-hit rule |
| karate (horde) | 185 / 72 / 16 / 98 / 24 | **292**/**74**/12/72/**37** · **253**/68/2/72/**39** (every horde cut on too) | no; over at 0 already |
| adventure | 83 / 34 / 2 / 122 / 24 | 62/28/1/23/**65** · 70/28/1/23/**65** | no: the supers' speed lines (`speedLines`, 65 live) on a row of 24 (`PAD=supers`, not staged) |
| adventure_br | 104 / 41 / 4 / 203 / 591 | 87/39/4/127/168 · **124**/**52**/4/127/174 | no, one sideways run: a shadow re-bake (30 shadow draws) on a bot's move; one run, not proven either way |
**So the two global switches stay 0**, and a per-mode gate ships the bars and the supers where every row held: `combat.supersDuel` **1** and
`combat.supersMixedcombat` **1** (`supers.ts COMBAT_SUPERS_BY_MODE`; a reader passes its mode, `combatBars2On('duel')`; a mode with no
entry reads the global switch exactly as before). What it would take for the others: Showdown, the supers' auras and pools on a phone
drawn as one mesh or dropped (a look cut on the supers, about 4 draws) and the slam's crack capped at one; Karate VS, the afterimage and
the glitch pool counted under its one-hit ceiling; the horde, its row at 0 first. `assumption:` the staged beat (director start, its
land, a heavy hit and a slam) is what a real super draws; the slam is called by the stage, so a mode whose own land draws no slam reads
one crack more here than in play.

**The horde does not hold, and the choice is the owner's.** Measured draws on its row of 185 (worst frame): as shipped 294 / 344;
LOD2 agents and plain accessories 268 / 296; and no ring onlookers 234 upright; and the set cuts 260 / 256; a near-only ink contour on
far agents 259 (no gain: the engaged agents stand inside 5 m; the knob was dropped); every ink contour off, a probe only (it also
loses the hit edge's look) 192 sideways. A merged body still draws once per part (each part keeps its own material), so the draws per
agent are the cost. Options: (a) fewer live agents on a phone (a difficulty number: not changed here); (b) one baked body per agent
(one mesh, one material, one draw plus one ink draw), not built: the kit bodies are textured (KTX2 maps a CPU cannot read back), so the
colour needs either flat per-part colours (the prints and faces go) or an atlas baked offline per kit in the asset pipeline; plus the
face morphs baked in, the shadow casters swapped, a pooled agent re-baked on each spawn, and the swap kept pop-free. Estimate: one day
for a flat-colour version and one more for the rig and the look; two to three days and a pipeline step for the atlas version. Expected,
from the parts count: about 13 draws fewer per agent, about 170-180 draws, inside but near the row.

**Performance Grade** (owner 2026-12-17, in all modes). The fights' live tally (`combat/fightTally.ts`: hits landed and taken, blocks,
parries, the specials, finishers and ultimates that connected) feeds the existing recipes (`lib/performance-grade/specs.ts`; the
Specials part ramps 0 -> 3, TUNED new). Proved on lane grade-rig's rig (`scripts/probes/grade-rig/`, this lane's additions: the five
fight routes and a `fighter` page bot that reads the fights' read-only seam `scene.metadata.fight`), on this lane's port 3981, seed 7:

| Mode | Good bot | Passive | Card inside both orientations | Shipped |
|---|---|---|---|---|
| showdown | A+ 100 (won 2-0; 24 landed, 7 taken, 5 specials) | F 11 | yes (once scrolled to) | `perf.gradeShowdown` **1** |
| mixedcombat | A- 86 (won 2-0) | F 0 | yes | `perf.gradeMixedcombat` **1** |
| karateVersus | A- 85 (won) | F 0 | yes | `perf.gradeKarateVersus` **1** |
| duel | B 77 (won 2-0 with the blade; with the fists the bot lost 0-2 by KO at 19 landed, 6 taken: D 45) | F 0 | yes | `perf.gradeDuel` **1** |
| karateEndless | F 23 | F 14 | yes | 0: not proven (the bot does not survive a wave, so good and passive do not separate) |

The grade's switch is read only in GameShell's end-screen side card, so the phone rows above are unmoved by it.

**Flags.** Look cuts: the four shipped knobs above. Tests changed: `performance-grade.test`'s proven list gains the four fights;
`ParticleBudget.test`'s two CONTROL lines and `combatFx.test`'s blink CONTROL used Showdown as "a mode with no phone ceiling" and now use
Tennis (Showdown has one); `arenaBuild.dressing.test`'s cage test keeps its assertion as the control at `perf.fightPhoneSet` 0 and checks
the merged rope mesh (same material, every vertex) at the shipped 1. New
TUNED numbers: `FIGHT_FAR_M` 25, the ceilings 20 / 30 / 0, the pins, the Specials ramp. `assumption:` one run is enough for karate_vs,
adventure and adventure_br, whose numbers these knobs do not change (the aura pool fix aside); the evidence JPGs show the canvas only
(the bars are DOM and the esbuild page draws no HUD).

## kaelor-wings, 2026-12-22 (the owner's card on the Kaelor line: "Rebuild the wings as real wing shapes, then show me"; group "Art · models")

The coordinator switched `art.kaelorLine` 1 → 0 because on the sheets the first frame's wings read as thin yellow sticks. They were a
fan of three thin finger cylinders with a skin laid flat between them, lifted 0.5 rad: from the side, the front and the play camera the
skin was nearly edge-on. This lane rebuilt the wings (`lib/sanctuary/kaelorWing.ts`, procedural vertex data) and ships the knob 1 again.

| Knob | Ships | What 1 does | Why it ships so |
|---|---|---|---|
| `art.kaelorLine` | **1** (was 0) | As in "models-k" above, with the wings rebuilt: each wing is one plane through the shoulder, raised and swept back and turned so its face shows to the side, the front, the back and the camera above. It has a leading-edge bone (thick at the root, from inside the shoulder through the elbow and wrist to the outer tip), three finger spars fanned back from the wrist, a broad membrane between them (about 0.36 m² a wing on the grown pup) with a scalloped trailing edge and a root on the flank, two layers so it never vanishes edge-on, and a thumb claw. Colours: the partner's own, the spars a shade darker, the membrane a shade lighter; Ember's spars and veins glow, Sand's wings are pale and banded in gold and longer in span, Tide's membrane is water-blue, Court has crisp light lines. | The wings read as wings on every sheet (3 species × 4 finishes; front, three-quarter, side, back, move, close-up, play distance). The `sanctuary` row holds in every finish, and is lighter than the first frame's (below). The road body is still one mesh inside the capsule. 0 builds today's body (tested). The owner sees the sheets before it reaches main. |

**The `sanctuary` row** (the same probe as "models-k": `scripts/probes/models-k/rows.sh` on this lane's port 3985, the fullest garden
`seed=1&met=all`, 7 creatures, SEED 7, RASTER 4, THROTTLE 4, CHECK; the worst frame's draws / active meshes; budget 279 / 185 for both).
Knob 0 measured again as the control: Court 180 / 100 upright and 236 / 156 sideways, the same as models-k's, so the columns compare.

| Partner (care) | Upright: first frame → rebuilt | Sideways: first frame → rebuilt |
|---|---|---|
| Pup, Ember (power) | 206 / 113 → 195 / 108 | 263 / 170 → 251 / 164 |
| Pup, Sand (speed) | 204 / 112 → 192 / 106 | 261 / 169 → 249 / 163 |
| Pup, Tide (focus) | 205 / 112 → 197 / 108 | 263 / 170 → 255 / 166 |
| Pup, Court (none) | 207 / 113 → 198 / 108 | **265 / 171** → 257 / 167 |
| Strider, Sand | 200 / 110 → 189 / 105 | 257 / 167 → 245 / 161 |
| Sprout, Tide | 203 / 109 → 195 / 105 | 256 / 162 → 247 / 157 |

The worst is now the pup in Court sideways, 257 / 167 (22 / 18 left; budget 279 / 185). Every run is inside (the sweep's own CHECK); texture 49.6 MB GPU in every run; no errors.
Why it is lighter: a wing is at most three meshes hanging straight from the stage's wing node (the spars with Ember's veins and Sand's
bands in their colour, the membrane, Court's lines), where the first frame had a node and a mesh per bone. Trimmed, a grown partner is 4
to 6 meshes lighter in every species and finish (`kaelorLine.test.ts` pins it); baked (`art.growthReads` 1) it is one mesh either way.

**The road.** With `art.creatureBodyV1` 1 the grown partner is still ONE baked mesh: on the gallery's phone profile 11 draws with 2
active meshes (the subject and the floor; the empty control 8 / 1) for the pup in Court and Sand, the strider in Sand and the sprout in
Ember (models-k's 12 draws was the desktop sheet's). Inside the capsule in every species × finish (`kaelorLine.test.ts`): the widest
reach is the pup in Sand, 0.999 m (limit 1.05 m; the first frame's widest was 0.993 m, the pup's tail), the tallest the strider in Sand,
1.54 m (limit 1.8 m).

**Numbers.** No tuned feel number, no gameplay, growth, stage or care number, no budget. Changed or new constants (all lane-new, never
signed off by the owner, flagged):
- `FRAME.span` (k) pup 0.68 → 0.78, strider 0.66 → 0.76, sprout 0.62 → 0.72: the wings are bigger so they read on a phone at play
  distance; held by the road capsule's reach. New `FRAME.root` (the membrane's root on the flank) per shape.
- `SWEEP` 0.32 and `LIFT` 0.5 are gone: the wing's directions are `WING_SPAN_DIR` (0.66, 0.66, −0.2) and `WING_CHORD_DIR` (0.3, −0.3,
  −0.9); the outline (`WING_ELBOW`, `WING_WRIST`, four `WING_TIPS`), `SCALLOP_DEPTH` 0.3 / `SCALLOP_LAST` 0.18, `BILLOW` 0.035,
  `BONE_R`, `SKIN_UP` 0.7 (the membrane's normals lean up so its underside is lit, not black, from the front).
- `SAND_SPAN` stays 1.15, now on the span only (the chord is unchanged): a longer, glider's wing that stays inside the reach.
- The palette (`finishPalette`): the bare frame's spars body → a shade darker (mix with #2b1d14, 0.35), its membrane 0.35 → 0.22 toward
  white (#fff7ed); Tide's spars a shade toward deep blue; Sand's membrane keeps the partner's hue (mix with #f3e3b5, 0.65; was #f3e3b5).

**Tail, horn and plate.** Checked on the sheets and left as they are: the tail and its fin read from the side and the back (Sand's
rings, Ember's vein, Tide's fins show), the brow horn reads beside the ears, the plate reads as a pale shell on the chest from the
front and the three-quarter. No idle fold: the stage's own flap still moves the wings.

**Pictures** (`scripts/probes/models-k/gallery.sh`, `SIDE_SHOT=1` for the side view; `scripts/probes/kaelor-wings/sheets.sh`): in
`/tmp/claude-0/s/588657014458/scratchpad/kaelor-wings/evidence/`. The "stick" side is the first frame (`587bba50`, knob 1), the
"after2" side this lane's. `grid-kgarden-{close,tq,play}.jpg` (before above after) and `-stick` / `-after2` alone;
`finish-{ember,sand,tide,court}-after2.jpg` (one a finish: the three species across every view) and their `-stick` twins. `grid-kgarden-play-crop.jpg`: the play-distance
shots cropped 4x around the creature (before above after), to judge the phone read.

**What is left.** The owner's look at the sheets before main. The names stay [PLACEHOLDER]; Chapters 6 and 7 (Sand, Tide) still do not
exist, so today a Swift or Sage partner shows the bare frame.

## grade-b — the Performance Grade's remaining modes, the recipe mis-reads fixed, the phone re-sweep (group "Performance grade", lane/grade-b, 2026-12-22)

Owner 2026-12-17: the grade covers every mode. grade-rig (above) proved three groups and listed what it found wrong in the recipes; this
lane fixes those mis-reads (each with a test in `lib/performance-grade/performance-grade.test.ts`), plays the remaining modes on the same
rig with better bots, and turns a switch on only on grade-rig's bar: a good player B or better, a passive one D or worse, the card the first
side card and inside the screen in portrait 390×844 and landscape 844×390, no page errors. The fights stay with lane/fight-perf.

### The recipe mis-reads, fixed (`lib/performance-grade/specs.ts`; each a stat the mode really posts)

- **Football.** The mode posts `yards` as the LAST play's gain (reset on every tackle and drive: 9 on a run whose best drive was 43).
  FootballRushMode now also posts `yardsTotal` (the session's yards, additive; `yards` is unchanged), and the recipe reads it, falling
  back to `yards` on an older run. **Flag:** the per-drive ramp **(10 → 60) → (5 → 40) yards a drive**, because the field is
  FIELD_LENGTH 40 m = 43 yards: a touchdown on every drive is 43 a drive, and the old ramp could not be filled (0.66 on a perfect run).
  A mis-read fix, not tuned to a bot.
- **Free run.** The mode posts its banked trick POINTS in `tricks` (9218 on one run), which the recipe read as a count (full at 8).
  FreeRunMode now also posts `tricksLanded` (a count, kept beside `combo.bank()` in one helper, additive), and the recipe reads it; with no
  count posted it falls back to the best chain alone. **Finding (not changed, not mine):** `lib/proofLine.ts` also reads freerun `tricks`
  as a count.
- **Velocity Kart.** A kart that never leaves the grid had full marks on Racing line (0 s off the track). Now `gates` 0 gives 0 ("never
  left the grid"); a run from before `gates` was posted reads as it did. The parked kart: F 35 → F 0.
- **Brain Brawl.** A night against the CPU posts `players: 1, cpu: 1`, and the recipe read it as a pure solo run. Now a CPU night reads
  the claims as "N to M" against the CPU; **flag:** the score is ramped to **900** (`BB_SOLO_PERFECT`, a night of right fast answers:
  847-866 on the rig's good nights), **was 2000** (0.42 on a 5-0 night); the label **"Categories claimed" → "Categories"** (the phone
  card cut the long one); a duel's "Steady answers" is **left out** (`best` there is the device's best score, not a streak). Weights
  unchanged (50 / 30 / 20).
- **Soccer, classic pens.** A classic shootout can never earn a bank, rainbow, curler or wall run (those are the breakaway's), so its
  Style read 0 on every classic run. PenaltyMode's end stats now also post `breakaway` (1 / 0) and `feints` (the feints that went in:
  `stylePts / FEINT_STYLE_PTS`, the only style a classic pen pays), additive; a classic run's Style reads its feints (full at 3) with
  a new tip, "Next time, flick the stick one way then the other before you kick." The breakaway reads as before.

No weight changed. No gameplay or feel number changed.

### Read-only probe seams (dev / agent only, behind `devOrAgentHooks()`)

`scene.metadata.footballRead.state()` (FootballRushMode: the carrier, the snap, the kick-return, the down, the defenders),
`scene.metadata.penaltyRead.state()` (precisionModes PenaltyMode: phase, style, round, keeping, the kicker's lean, the reticle),
`scene.metadata.danceRead.state()` (DanceMode: the phase, the heard song time and the next step). The rig's `drive.mjs` now also puts
`AudioContext.currentTime` on its virtual clock (a rig-only instrument), so the dance's `SongClock` runs on the rig.

### The bots (`scripts/probes/grade-rig/bots.page.js`)

Football (catches the kick, picks the open lane, dodges on the closing speed, trucks when ready); free run (re-latches the camera-relative
stick and steers in the camera's basis; the low lane; under a gap's anchor it grapples, else jumps at the lip; vaults, slides, overdrive);
penalty (classic: one feint, a driven kick 0.5 m off centre at knee height where the keeper's dive to a post leaves room, power 0.48-0.53
before the curl; in goal it reads the kicker's lean at the strike); dance (taps on the next step, good ± 15 ms, poor 80-200 ms off and a
step in three skipped); skateboarding (ollie, grabs, manuals balanced on the needle, the line toward coins); surfing (pumps, wave moves,
pop and air); snowboarding (hops and a grab); carnival (one strategy per event); Velocity Kart (the racing line ahead, braking over the
hold speed, boost on straights, items); Brain Brawl (the quiz bot: good 90 % right in 0.8-1.4 s, poor 40 % in 2.5-4.5 s).

### Every remaining mode, played (posted stats regraded on the recipes above; every card the first side card, inside the screen in both views, 0 page errors)

| Mode | Good | Poor | Nobody playing | Switch |
|---|---|---|---|---|
| Snowboarding | A (93.8) seeds 7, 9: 30 of 30 gates, 17 tricks | C+ (68.8) (grade-rig's poor rider) | F (0) | 0 → **1** |
| Surfing | A+ (100) seed 7: 191 pumps, 4 barrels | F (5) seed 11 | F (0) | 0 → **1** |
| Free run | B (77) seeds 7, 9, 3: the course in 35 s, 0 bails, 11 tricks landed | F (31.5) seed 11, F (42) seed 7 | F (30) | 0 → **1** |
| Brain Brawl (a CPU night) | A- (85.5) seed 7, A+ (98.7) seed 11 | F (0) seed 3, F (15.8) seed 5; B+ (83.8) seed 11 (5 of 7 right by the dice) | F (0) | 0 → **1** |
| Dance | A+ (100) seeds 7, 9: 29 of 29 perfect | F (8.2) seed 11 | F (0) | 0 → **1** |
| Soccer (penalties) | classic pens A (90) seeds 7, 9, 3: 4 goals, 2 feints, they scored 1-2 | classic F (40) seeds 11, 7 | breakaway F (21.8); classic: the aim waits, nothing posted | **0** |
| Football | B (75) seed 7, C+ (66) seed 3, D (52) seed 11 | D (45): 5 touchdowns, 215 yards | D (45): 5 touchdowns | **0** |
| Skateboarding | C+ (69.7) seed 7, C+ (69) seed 9: 2 of 9 goals, 2 coins | D (46.7) (grade-rig) | F (0) | **0** |
| Velocity Kart | F (30.4) seed 7: 17 gates, 4th of 4 | F (25) (grade-rig) | F (0) (was F 35) | **0** |
| Carnival | B+ (84.7) seed 7; F (27.3 / 26.8 / 8.9) seeds 9, 3, 11 | F (9.2) seed 11 | the board waits for GO, nothing posted | **0** |
| Music | not played | | | **0** |

**Why each 0:**
- **Soccer.** The bar holds on classic pens (A 90 three times, poor F 40). But the pens a player gets by default are the BREAKAWAY
  (Y switches), and no rig bot plays the breakaway well yet: the switch covers both, so it waits for a good breakaway run.
- **Football. Finding (gameplay, not changed):** a player who touches nothing scores a touchdown on every drive. The snap goes by itself
  after PRESNAP_AUTOSNAP_SEC (3 s) and the kick return runs the ramp lane, so the passive run posts 5 of 5 drives, 215 yards, D 45, and a
  good run reads B 75 at best. A grade cannot separate players the game itself does not separate; the owner's call on the auto-snap.
- **Skateboarding.** The good bot lands 55-63 tricks and 14-22 chains but reaches 2 of 9 goal lines and 2 coins (C+ 69-70); the line
  through the plaza needs a better bot. Not tuned toward it.
- **Velocity Kart.** The bot holds the track now (11 s off it, was 28-63) but finishes last of 4; not yet a good driver.
- **Carnival.** Six events with six control sets; the bot wins some (B+ on one night) and loses Hot Shot and Coin Storm on the others.
- **Music.** The Studio's PERFORM set has no probe seam and no bot.

`assumption:` "passive" is the nobody-playing run and a do-the-minimum run, as grade-rig read it; a poor bot is a separate, weaker player
and its grade is reported, not held to D. Two poor runs grade above D: snowboarding's C+ 68.8 (grade-rig's poor rider clears gates) and
Brain Brawl's seed 11 (the 40 % bot answered 5 of 7 right, a ~10 % chance; that night was a good night and the grade says so).

`assumption:` Brain Brawl was played as one player against the CPU (what a player alone gets); a two-player duel was not played on the
rig (one pad). Its recipe is the duel family's (claims against the other player, the score), covered by the unit test; flagged here in
case the owner wants a played duel before it counts.

**Phone rows**, grade off → on (the mode's switch; `?perf=off`), the same seeded game, frame 900 | worst of frames 1-905:

| Mode, view | draws | active meshes | skinned (worst) | particles (worst) | texture MB |
|---|---|---|---|---|---|
| dance portrait [226 / 76 / 10 / 120 / 134] | 112 → 112 \| 116 → 222; repeat 226 → 228 | 42 → 42 | 10 → 10 | 174 → 174 | 96 → 96 |
| dance landscape | 189 → 189 \| 372 → 380 | 59 → 59 | 12 → 12 | 174 → 174 | 96 → 96 |
| snowboard portrait [227 / 120 / 11 / 275 / 173] | 107 → 113 \| 187 → 187 | 75 → 75 \| 109 → 109 | 8 → 8 | 913 → 911 | 153 → 153 |
| snowboard landscape | 180 → 180 \| 218 → 218 | 101 → 101 \| 117 → 117 | 11 → 11 | 911 → 910 | 153 → 153 |
| surf portrait [184 / 92 / 9 / 53 / 210] | 70 → 70 \| 151 → 151 | 41 → 41 \| 76 → 76 | 11 → 11 | 670 → 670 | 136 → 136 |
| surf landscape | 153 → 152 \| 159 → 159 | 76 → 75 \| 124 → 129 | 11 → 11 | 674 → 673 | 136 → 136 |
| Brain Brawl portrait [370 / 130 / 16 / 34 / 179] | 132 → 132 \| 166 → 260; repeat 260 → 166 | 59 → 59 | 7 → 7 | 60 → 60 | 91 → 91 |
| Brain Brawl landscape | 272 → 272 \| 306 → 306 | 108 → 108 | 17 → 17 | 60 → 60 | 149 → 149 |
| free run portrait [166 / 66 / 5 / 72 / 65] | 64 → 64 \| 121 → 126 | 34 → 34 \| 47 → 47 | 8 → 8 | 113 → 113 | 54 → 54 |
| free run landscape | 66 → 66 \| 147 → 147 | 36 → 36 \| 54 → 54 | 8 → 8 | 113 → 113 | 54 → 54 |

The switch is read only by the end screen, which these runs never reach. The portrait worst-draw jumps (dance 116 → 222, Brain Brawl
166 → 260) are the rig's draw-counter step catching two renders in one sampled frame: the repeat pair reversed Brain Brawl (260 off, 166
on) and evened dance (226 / 228). Frame 900 matches in every pair. **Findings (off as much as on; no limit changed):** dance's worst draws
226-380 (row 226), particles 174 (120), skinned 12 (10) in landscape; snowboarding's particles 910 (275); surfing's particles 670 (53),
skinned 11 (9), active meshes 124-129 (92) in landscape; Brain Brawl's particles 60 (34), skinned 17 (16) in landscape; free run's skinned
8 (5), particles 113 (72). These are the rig's profile (1× pixels, no throttle, the page bot's play), not `_perf-sweep.mts`'s, where the rows
were measured; a sweep of these modes there is the place to judge them.

### The phone re-sweep (`scripts/probes/_perf-sweep.mts`, as the rows were measured), worst of 3 runs, both orientations

`scripts/probes/grade-rig/sweep.sh` runs the unchanged probe on a static page (`sweep-entry.mjs`: the registry's mode, and
`?mode=tiebreak_v` for `TennisTiebreakMode`, the tiebreak /play/tiebreak routes to today): 390×844 and 844×390, DPR 3, the mobile tier,
4× CPU, SwiftShader, `?perf=off`, RASTER 4, 6 game seconds, seeds 7, 8, 9; three probes at a time inside each gate hold, a hold resuming
the last. golf, derby and volleyball never reached READY on it: they wait on the shader pre-warm's 8 s cap, which reads
`performance.now()` and the probe's virtual clock freezes while nothing renders (finish-p7's finding), so those three run with
finish-p7's `IDLE_REAL_MS=3000` (`assumption:` volleyball's stall is the same pre-warm wait; it played once given the real clock).

| Mode, view | draws | active meshes | skinned bodies | texture MB | particles | page errors |
|---|---|---|---|---|---|---|
| threepoint portrait | 149 / 264 | 69 / 103 | 8 / 10 | 162 / 173 | 18 / 18 | 0 |
| threepoint landscape | 239 / 264 | 99 / 103 | 8 / 10 | 162 / 173 | 18 / 18 | 0 |
| golf portrait | 118 / 192 | 67 / 93 | 5 / 14 | 103 / 183 | **10** / 0 | 0 |
| golf landscape | 138 / 192 | 75 / 93 | 5 / 14 | 103 / 183 | **10** / 0 | 0 |
| derby portrait | 191 / 344 | 77 / 123 | 10 / 12 | 151 / 177 | 0 / 0 | 0 |
| derby landscape | 319 / 344 | 118 / 123 | 10 / 12 | 151 / 177 | 0 / 0 | 0 |
| sprint portrait | 84 / 107 | 33 / 45 | 2 / 3 | 53 / 64 | 39 / 39 | 0 |
| sprint landscape | 91 / 107 | 37 / 45 | 2 / 3 | 53 / 64 | 39 / 39 | 0 |
| volleyball portrait | 175 / 242 | 68 / 92 | 4 / 5 | 125 / 147 | 39 / 46 | 0 |
| volleyball landscape | 217 / 242 | 86 / 92 | 4 / 5 | 125 / 147 | 39 / 46 | 0 |
| aeroaces portrait | 110 / 161 | 66 / 69 | 1 / 2 | 64 / 256 | **60** / 0 | 0 |
| aeroaces landscape | 118 / 161 | **93** / 69 | 1 / 2 | 64 / 256 | **71** / 0 | 0 |
| who_scene_it portrait | 65 / 80 | 25 / 33 | 2 / 3 | 163 / 183 | 0 / 0 | 0 |
| who_scene_it landscape | **103** / 80 | **38** / 33 | 2 / 3 | 163 / 183 | 0 / 0 | 0 |
| tiebreak (the registry's `TiebreakMode`) portrait | 79 / 88 | 37 / 38 | 2 / 3 | 57 / 63 | 10 / 12 | 0 |
| tiebreak (the registry's) landscape | 84 / 88 | **42** / 38 | 2 / 3 | 57 / 63 | 10 / 12 | 0 |
| tiebreak as routed (`TennisTiebreakMode`) portrait | **124** / 88 | **56** / 38 | 2 / 3 | 58 / 63 | **30** / 12 | 0 |
| tiebreak as routed, landscape | **130** / 88 | **63** / 38 | 2 / 3 | 58 / 63 | **30** / 12 | 0 |

Measured / the `mobileBudget.json` row (portrait rows, read against both views); **bold** is over. No limit changed, and none of this is
the grade's: the sweep plays the scene only, and the grade lives in the end screen, which it never reaches. **Findings for the rows'
owners:** golf and Aero Aces draw particles their rows hold at 0 (10; 60-71); the tiebreak row was measured on `TiebreakMode`, but
/play/tiebreak plays `TennisTiebreakMode`, which is over it on draws, active meshes and particles in both views; in landscape (where no
row was measured) Who Scene It, Aero Aces and the registry tiebreak go over on active meshes, and Who Scene It on draws. threePoint,
derby, sprint and volleyball sit inside their rows, and threePoint's particles are at its 18.

**Flags:** football's per-drive yards ramp (10 → 60) → (5 → 40); Brain Brawl's solo score ramp 2000 → 900, its label, and a duel's
Steady answers left out; classic pens' Style reads feints (new tip). All are mis-read fixes, each with a test; no weight changed and
no bot was tuned toward a grade. No feel or gameplay number changed.

**Knobs:** no new knob. The switches flipped follow grade-rig's precedent (the knob's def and the switches.ts constant):
`perf.gradeFreerun`, `perf.gradeSnowboarding`, `perf.gradeSurfing`, `perf.gradeBrainBrawl`, `perf.gradeDance` 0 → 1.

Evidence: `/tmp/claude-0/s/588657014458/scratchpad/grade-b/evidence/` (each run's JSON as `<mode>-<run>.<hold>.json`, and the end-card
pictures `<mode>-<run>-end-<portrait|landscape>-<top|card>.jpg`); the sweep records in `/tmp/claude-0/s/588657014458/scratchpad/grade-b/sweep/`.

---

## grade-c — the Performance Grade in the last six modes, and football's defence reads an idle runner (groups "Performance grade" and "Football", lane/grade-c, 2026-12-23)

Owner 2026-12-17: the grade covers every mode. grade-b (above) left six at 0. Same rig (`scripts/probes/grade-rig`), same bar: a good
player B or better, a player who plays nothing D or worse, the card the first side card and inside the screen in portrait 390×844 and
landscape 844×390, no page errors. All six are on now.

### Every mode, played on the final bots (0 page errors; the card is the first side card and fits in both views in every run that
showed it: the seed 7, 3 and 11 skateboarding runs of the second hold were played with the switch still off)

| Mode | Good | Poor | Nobody playing | Switch |
|---|---|---|---|---|
| Soccer (penalties) | the breakaway: A+ (100) seeds 5, 9, 11; A- (86.7) seed 7, (86.2) seed 3; B (76.7) seed 13. Classic pens: A (90) seed 9 | breakaway F (20.9) seed 7; classic F (40) seed 7 | F (21.8) seed 7 | 0 → **1** |
| Skateboarding | A (91.7) and B (78.7) seed 7; B+ (82.7) and B (79.2) seed 3; B (78.5, 76.5) seed 11: 3-6 of 9 goals, 46-58 tricks | F (40.7) seed 7 | F (0) seed 7 | 0 → **1** |
| Velocity Kart | B (79) seed 7; B+ (80.9) seeds 3, 11: 1st of 4, gold | D (46) seed 7 | F (0) seed 7 | 0 → **1** |
| Carnival | A+ (100) seeds 7, 9, 11, 3 | F (28.2) seed 7 | F (30) seed 7 | 0 → **1** |
| Music | A+ (100) seed 7, A+ (99.5) seed 3, A (91.1) seed 11 (regraded on the recipe below; the cards read A 92, B 78, B- 72) | F (2.4) seed 7 | F (0) seed 7 | 0 → **1** |
| Football | A- (85) seed 7, A (90) seeds 3, 11 | D (45) seeds 7, 3, 11 (also a player who only leans the stick) | F (11) seeds 7, 3, 11 | 0 → **1** |

`assumption:` "nobody playing" is a player who only does what starts the mode: music's PLAY and END SET, the carnival's night card. The
music room and the carnival board wait for that press, so without it nothing is ever posted.

### Recipe mis-reads, fixed (`lib/performance-grade/specs.ts`; each with a test; no weight changed)

- **Soccer.** A loose ball hit again (an overdrive) counted as another kick, so a parry you put in read as one goal from two kicks.
  Kicks are now strikes − overdrives, never under 5. It is rare: only the poor bot hit one
  (one strike of five), and its grade did not move.
- **Music.** The streak was read as a share of every note in the set, and a set runs as long as the player likes, so the same playing
  read lower the longer it went on: three sets of 338 notes at 94-96 % accuracy (the room's own grades A, A, S) read B- 72, B 78, A 92 by
  where the few misses fell. **Flag:** the streak is read against at most **`MUSIC_STREAK_NOTES` 100** notes (new), so full marks come at
  60 in a row, was 60 % of the whole set (203 in a row here). A set under 100 notes reads as it did, and dance is untouched.
- **Football.** Evasion was full at 3 men beaten a drive. The front is three men and the two blockers see to most of them, so a drive that
  scores on its first run meets one: 20 clean drives on the rig were 20 touchdowns, no tackle and 20 men beaten, and read 0.33. Only a
  player tackled over and over met three. **Flag:** full at **3 → 1** a drive. **Football's pass rests on this change:** on the old
  mark the same good runner read C 60 to C+ 65 (four runs), and grade-b's runner C- 56 to B 75. On the new one grade-b's runner reads
  C+ 68 to A+ 95, five of six at B or better (the C+ is seed 3 with the idle defence on: one truck, bronze). If the owner wants three
  men a drive kept, football's switch goes back to 0.
- **Tips.** Music gave the dance's tips ("keep the moves small") and the skate plaza the slope's ("look ahead to the next gate"). Both
  have their own words now: `setBeat`, `setCombo`, `setClean`, `plazaGoals`, `plazaCoins`.

### The bots (`scripts/probes/grade-rig/bots.page.js`)

- **Soccer, the breakaway.** Good: three runs in five go round the keeper (3-4 m wide, cut across him as he comes, finish into the corner
  he left, half of them off the slide), the rest are the rainbow flick. The first version only flicked and read C 60, C 64, C+ 68, B+ 84,
  A- 87, A+ 100 on the same six seeds: see finding 1.
  Poor: straight up the middle, an early shot.
- **Skateboarding.** The golden patrol rail as it moves, the flat bar over the gap, the pyramid's hubba, and coins between them; the tricks
  as in grade-b.
- **Velocity Kart.** The rocket start on "2", the gas squeezed again when the speed sags (finding 2), the drift held through the bend.
- **Carnival.** Varied flips, one Hot Shot corner, and Coin Storm's live coins (the bot read a stale list before).
- **Music.** New: builds a kick, snare and hats beat with the page's own buttons, opens PERFORM, plays H J K L on the notes, ends the set
  after 24 bars. The virtual clock now runs in the room (it has no 3D scene, so nothing asked for frames).

Read-only probe seams, dev and agent runs only (`devOrAgentHooks()`): `penaltyRead.state()` carries the breakaway (never the keeper's read),
`__FEL_PERFORM__.read` the open notes.

- **Football.** Good: takes the nearest man on while a move is ready and times it on the tackler's own lead on him (head on, the hit comes
  from 2-3 m away: grade-b's runner pressed late, and half its moves met nobody). New, `light`: leans the stick from side to side and
  presses nothing.

### Football: the defence stops a runner who does nothing (knob `football.idleDefence`, 0 or 1, ships **1**; the owner can turn it back)

The ball snaps by itself after 3 s and the carrier jogs upfield with no stick, both on purpose. So a player who touched nothing scored on
all 5 drives, on seeds 3, 7 and 11. The coordinator chose to keep both and have the defence read him (reversible).

*What it does* (`lib/babylon/core/idleDefence.ts`, pure, with a test; the wiring is in `FootballRushMode.ts`): after a play nobody touched,
if still nobody touches anything, the front walks up into the box in front of him before the ball comes out and holds there, and a man he
runs into tackles him. The hint says "THEY ARE CROWDING THE LINE — steer, or make a move". One steer, push, button or trigger before the
snap puts the front back in its own places before the snap reads it; one after the snap sets the men running as usual. Somebody playing
never meets it: a play with one input in it makes the next front the usual one.

| Player | Seeds | Touchdowns of 5, before → after | Points, before → after |
|---|---|---|---|
| touches nothing | 7, 3, 11 | 5, 5, 5 → **1, 1, 1** | 650, 650, 650 → 130, 130, 130 |
| only leans the stick | 7, 3, 11 | 5, 5, 5 → 5, 5, 5 | 595, 605, 565 → 595, 600, 605 |
| poor | 7, 3, 11 | 5, 5, 5 → 5, 5, 5 | 560, 560, 560 → 560, 560, 560 |
| good | 7, 3, 11 | 5, 5, 5 → 5, 5, 5 | 780, 770, 760 → 850, 685, 800 (grade-b's runs before it: 690-815) |

The one touchdown left is the first drive: nobody has read him yet. `assumption:` holding the stick straight up counts as playing (it is
more than nothing, and a small child does it), so a player who only pushes up still scores; so does one who only leans.

**Flag, new numbers (`IDLE_BOX`; none existed before):** the box 2.2 m in front of him, men 1.3 m apart, rows of three 1.6 m apart; the walk
up runs from 25 % to 92 % of the wait for the ball; a stick or trigger past 0.2 is somebody playing; the tackle at 0.9 m, the running man's
own contact radius. No running speed, no auto-snap time and no other football number changed.

**Phone row** (221 draws / 62 active meshes), the idle runner's second drive, frame 1100, 0 → 1: sideways 210 → 210 draws, 56 → 56 meshes;
upright 144 → 204 draws, 42 → 54 meshes (the two games are at different moments there: a runner loose upfield against one stopped at the
line). Both inside the row at that frame. The worst
single frame in the first 1500: sideways 286 → 286 draws, 56 → 57 meshes; upright 304 → 324 draws, 49 → 55 meshes, so one frame is over 221
with the knob off as well. The men are the pooled front, so no body, mesh or texture is added. A play somebody touches is the same as
before.

### Phone rows, grade off → on, the same seeded game, frame 900 | worst of frames 1-905

| Mode, view | draws | active meshes | skinned (worst) | particles | texture MB |
|---|---|---|---|---|---|
| soccer portrait | 79 → 79 \| 115 → 115 | 34 → 34 \| 38 → 38 | 6 → 6 | 34 → 34 \| 40 → 40 | 72 → 72 |
| soccer landscape | 84 → 84 \| 121 → 121 | 39 → 39 \| 44 → 44 | 6 → 6 | 34 → 34 \| 40 → 40 | 72 → 72 |
| skateboarding portrait | 120 → 121 \| 323 → 323 | 70 → 79 \| 94 → 83 | 8 → 7 | 48 → 20 \| 65 → 62 | 172 → 172 |
| skateboarding landscape | 161 → 161 \| 374 → 374 | 103 → 103 \| 136 → 136 | 12 → 12 | 47 → 47 \| 64 → 64 | 172 → 172 |
| Velocity Kart portrait | 88 → 88 \| 253 → 253 | 50 → 50 \| 88 → 88 | 6 → 6 | 118 → 115 \| 290 → 290 | 117 → 117 |
| Velocity Kart landscape | 93 → 93 \| 263 → 263 | 56 → 56 \| 115 → 115 | 6 → 6 | 118 → 115 \| 290 → 290 | 117 → 117 |
| carnival portrait | 51 → 45 \| 100 → 100 | 22 → 17 \| 53 → 53 | 6 → 6 | 18 → 0 \| 240 → 240 | 181 → 189 |
| carnival landscape | 73 → 85 \| 117 → 313; repeat 313 → 117 | 23 → 48 \| 70 → 82; repeat 82 → 70 | 6 → 6 | 130 → 0 \| 240 → 240 | 195 → 195 |
| football portrait (frame 900) | 126 → 133 \| 187 → 187 | 37 → 37 \| 45 → 45 | 8 → 8 | 31 → 30 \| 198 → 197 | 137 → 137 |
| football landscape (frame 900) | 208 → 208 \| 286 → 286 | 54 → 54 \| 56 → 56 | 10 → 10 | 30 → 30 \| 195 → 196 | 137 → 137 |

The switch is read only by the end screen, which these runs never reach, so off and on should match. Where they do not (the carnival,
skateboarding in portrait) the two runs parted by a few frames; the carnival's repeat pair came out the other way round. Music has no 3D
scene and no row. No limit was changed. **Findings, off as much as on, for the rows' owners** (this rig: 1× pixels, no throttle, a page bot):
over their `mobileBudget.json` rows here are soccer's draws (row 98), skinned bodies (3) in both views; skateboarding's draws (317),
active meshes in landscape (98), skinned in landscape (11), particles (0); Velocity Kart's active meshes (80), particles (0); the carnival's
skinned (3), particles (0), and its worst frame's draws (255) and meshes (71) in landscape.

### Findings (gameplay; not changed, the owner's call)

1. **Soccer: the parry off a rainbow flick cannot be hit again.** The banner says "PARRIED — BACK AT YOU! hit it again", but the ball
   passes the striker while the flick still has him in the air (A answers "IN THE AIR"), and by the time he lands it is 5 m behind a
   runner who only jogs forward. None of the 25 such parries in the flick-only runs was hit again. The keeper reads a corner 62 % of the time, so flicks alone lose.
2. **Velocity Kart: a hit sticks to a held gas.** While the kart spins, `S.input.throttle *= 0.3` (`VelocityKartMode.ts`) rewrites the held
   value every frame, and nothing puts it back until the trigger moves. A player who holds the gas through a hit crawls until they let
   go and squeeze again.
3. **Carnival: SLAM RUSH never counts.** Its one verb, CHARGE, is the right trigger, and the empty-round check
   (`carnivalEmptyRound.ts` `isPlayInput`) does not count triggers, so a player who only charges is told "NO PLAY, NOTHING SAVED", 0-0.
   On a night with it the best is 3 events of 4 (still full marks on the card).
4. **Carnival: nobody playing reads 0.60 on Points.** 0-0 is a level score, so the passive night is F 30, not 0. Under the bar, not changed.
5. **Football: leaning the stick scores every drive.** The light runner and the poor one score 5 of 5 as well, so touchdowns alone do not
   tell a good player from a poor one: the grade does it on men beaten, power runs and the medal (D 45 against B and up).

### Small leftovers, done

`lib/proofLine.ts` read free run's `tricks` (points) as a count; it reads `tricksLanded` now and says no count on an older result, with a
test. Comments naming other companies' games were reworded in the files this lane touched (`kartRules.ts`,
`precisionModes.ts`, `FootballRushMode.ts`).

**Knobs:** new, `football.idleDefence` (ships 1). `perf.gradeSoccer`, `perf.gradeFootball`, `perf.gradeSkateboarding`, `perf.gradeVelocityKart`, `perf.gradeCarnival`, `perf.gradeMusic` 0 → 1.
No feel or gameplay number changed but football's idle defence, above.

Evidence: `/tmp/claude-0/s/588657014458/scratchpad/grade-c/evidence/` (each run's JSON, and the end-card pictures).

---

## football-perf (2026-12-23): football back inside its phone row

Football's row in `mobileBudget.json` is 221 draws, 62 active meshes, 8 bodies, 232 MB of textures and 12 live particles. The row was measured
**upright only** (2026-10-06); sideways had never been held against it. Method: `_perf-sweep.mts`, the phone tier, seed 7, the worst frame of
3 runs an orientation, on the esbuild static page.

| Orientation | `perf.footballPhoneSet` | draws (221) | shadow draws in that frame | active meshes (62) | bodies (8) | texture MB (232) | particles (12) |
|---|---|---|---|---|---|---|---|
| upright | 0 | **241** | 120 | **84** | 6 | 137 | **90** |
| upright | **1 (ships)** | 173 | 18 | 48 | 6 | 137 | **90** |
| upright | 1, `perf.footballPhoneFx` 1 (one run) | 173 | 18 | 49 | 6 | 137 | 8 |
| sideways | 0 | **336** | 120 | **117** | 6 | 137 | **90** |
| sideways | **1 (ships)** | 212 | 18 | 56 | 6 | 137 | **90** |
| sideways | 1, `perf.footballPhoneFx` 1 (one run) | 210 | 18 | 56 | 6 | 137 | 8 |

**What the worst frame was.** Two things on top of each other.
1. *The shadow map redrawn whole.* A phone bakes the still casters into its shadow map once. Football's aim arrow, catch ring, coin and balls
   counted as still, so the first time one was shown or moved (about 1.7 s in) the whole stadium was baked again: 119 or 120 shadow draws in
   that frame against 18 in an ordinary one.
2. *The set, a mesh a piece.* Sideways about 67 of the 117 active meshes were still scenery. The built scenery of 2026-12-17
   (`venue.structuresV1`, commit d3ec9b961) is 19 of them (98 with it off; 13 upright, 71 with it off), so it is the largest dated addition
   since the row, and not the whole of it: without it football was still over. The rest cannot be dated: the history before 2026-11-24 is one
   squashed merge. The 14 to 16 "skeletons" are skinned meshes; the people are 6, as when the row was measured.

**`perf.footballPhoneSet` (0 to 1, ships 1).** The phone tier only. The 74 still pieces are baked into 6 meshes with 47 looks
(`scene/staticSetMerge.ts`), and the marks and balls are shadow movers from the start (`modes/footballPhoneSet.ts`). The pieces keep casting
their own shadows; any piece that is hidden, faded, moved or repainted puts its group back in the same frame. No re-bake is left in play.
*The same picture, proved in one frame* (`scripts/probes/football-perf/ab.mts`: the clock stopped, merged against pieces at 1, 3 and 6 s,
upright and sideways, at the phone's own backing): with the bodies out of the picture 0 pixels differ in four of the six, and one pixel by
1/255 in the other two. With the bodies in, a body's own cloth and hair move between two renders of the same frame, with or without the merge.
At 1 s up to 28 pixels on one far defender differ (at most 33/255); why was not established.

**`perf.footballPhoneFx` (0 to 1, ships 0: the owner's call).** The particle row was 12 and 90 are live: 22 to 29 moths under the floodlights, and a
tackle's 26 dust and 42 turf pieces. This knob holds them to 8 (about 3 moths, about 7 pieces off a tackle). It is a visible cut, so it waits.
The touchdown's pyro jets are not held by it, and no run here scored.

**Cost.** The baked copies are 51k more vertices sent a frame upright and 48k sideways (a merged look is drawn whole when any of it is in view), and
about 5 MB of heap.
assumption: that is cheaper on a phone than the draws it saves; it was measured on a software renderer, not on a phone.

**The same drift elsewhere** (one run an orientation, seed 7, worst frame, measured budgets in brackets as draws / meshes / particles; nothing changed there):

| Mode | upright | sideways | over |
|---|---|---|---|
| `penalty` (98 / 44 / 47) | 85 / 40 / 40 | 93 / **48** / 40 | meshes, sideways |
| `tennis` (138 / 59 / 36) | 120 / 54 / 30 | 131 / **62** / 30 | meshes, sideways |
| `golf` (192 / 93 / 0) | 118 / 67 / **10** | 138 / 75 / **10** | particles, both |
| `baseball` (214 / 93 / 0) | 182 / 65 / 0 | 211 / 93 / 0 | nothing; sideways it is on the mesh limit |
| `derby` (344 / 123 / 0) | 191 / 77 / 0 | 319 / 118 / 0 | nothing |
| `volleyball` (242 / 92 / 46) | 174 / 68 / 19 | 217 / 86 / 38 | nothing |

Derby, golf, tennis and volleyball need `IDLE_REAL_MS=3000` on the static page, or they never leave loading (the models-p finding). In all of
them but penalty the worst frame carries far more shadow draws than an ordinary one (30 to 80 against 5 to 18), as football's did.

---

## creature-size, 2026-12-23 (owner 2026-12-22: "Scale up, then on"; group "Art · models", lane/creature-size)

| Knob | Ships | What changed |
|---|---|---|
| `art.creatureBodyV1` | **0 → 1** | The road partner (story, yard, Coast, Battle Royale) and the Coast's creatures wear the garden body, drawn bigger on the road (`ROAD_SIZE` in `creatureBody.ts`) |
| `art.foeBodiesV1` | **0 → 1** | The story's foes and bosses are the built stand-ins, rebuilt broader and taller inside the same solids (`foeBodies.ts`) |

**A bug found on the way, fixed first.** A baked body's bounding box stayed where the body was built (`bodyBake.ts`, `doNotSyncBoundingInfo`),
so with either switch at 1 a partner or foe vanished once that spot left the view. In the real game before the fix the story's partner,
the Battle Royale's summon and the Coast's creatures were not drawn at all. Both switches shipped 0, so no player saw it. It is also why
the models-c Battle Royale row "showed no change": the body was not being drawn. The box now travels with the body
(`bodyBake.test.ts` "its box travels with it").
Checked over live frames (`WATCH=1` in `scripts/probes/creature-size/shots.mts`; Battle Royale upright, the story's camp and Stillwarden
sideways): bodies on the screen that the engine did not draw were 84 of 302 before the fix and 0 of 301 after it.

**Size on the phone's story camera** (`scripts/probes/creature-size/measure.ts`, CSS px of height at play distance; the old stand-in by its
box, as models-c measured it, and by what it really shows, since a capsule does not fill its box):

| Body | Old, box (visible) | New, before | New, now |
|---|---|---|---|
| Pup, stage 0 / 1 / 2 | 96 / 129 / 162 (72 / 96 / 124) | 80 / 105 / 131; 181 with Kaelor's wings | 98 / 129 / 161; 209 with Kaelor's wings |
| Strider, stage 0 / 1 / 2 | the same | 103 / 137 / 170; 188 | 104 / 138 / 172 (15 % wider); 190 |
| Sprout, stage 0 / 1 / 2 | the same | 65 / 86 / 107; 150 | 98 / 130 / 161; 195 |
| Brute | 395 | 325 | 380 |
| Stonebanner | 477 | 400 | 463 |
| Stillwarden | 693 (547) | 510 | 613 |
| Skitter / caster / flyer / swarm / Glint | 193 / 267 / 170 / 124 / 142 (143 / 211 / 116 / 85 / 97) | 94 / 215 / 93 / 70 / 65 | 153 / 234 / 116 / 87 / 94 |

**The gap, on purpose.** The brute and Stonebanner stand 220 and 274 px wide against the boxes' 297 and 373. The boxes' corners stood
0.25 to 0.31 m outside the circle the game hits; a player's hit passed through them. The new bodies stay inside that circle at rest, about
as wide as it allows. In a swing they go no farther than the old boxes did (1.15 m and 1.39 m; the boxes 1.15 and 1.41); the Stillwarden's
wind-up reaches 2.10 m (1.99 before this lane).

**Kaelor's wings.** Never drawn smaller than lane/kaelor-wings shipped them (1.00 to 1.10 of that size, every species and finish) and
inside the 1.05 m limit. On the pup and the sprout the tail is drawn in 1 to 7 % to make room. One finish needed more: the pup's Sand
wing at full size on the full body reached 1.056 m, so that body is 1.13 of the garden's instead of 1.23 (still taller than the
capsule: 1.46 m to 1.20 m).

**Phone rows**, both switches 0 → 1 with `art.kaelorLine` 1: typical frame (worst frame) as draws / active meshes / texture MB on the GPU.
At 1 each is the worst of 3 runs (`scripts/probes/creature-size/rows.sh`, seeds 7, 8, 9); at 0 one run. Every row holds; no budget moved.

| Row (budget) | Upright | Sideways |
|---|---|---|
| `adventure`, the yard (83 / 34 / 122) | 45 (46) / 18 (19) / 23 → 41 (42) / 16 (17) / 23 | 45 (46) / 19 (19) / 23 → 42 (42) / 17 (17) / 23 |
| `coast_zone` (164 / 81 / 76) | 82 (106) / 36 (49) / 50 → 75 (99) / 35 (48) / 50 | 92 (121) / 45 (63) / 50 → 83 (110) / 44 (59) / 50 |
| `adventure_br` (104 / 41 / 203) | 65 (90) / 31 (35) / 147 → 65 (90) / 31 (35) / 147 | 67 (91) / 31 (37) / 147 → 67 (91) / 31 (37) / 147 |
| `adventure-story`, worst frame (86 / 52 / 48) | 78 / 39 / 30 → 78 / 39 / 30 | 79 / 39 / 30 → 79 / 39 / 30 |

Two sweeps do not exercise these bodies: the Battle Royale's never calls the partner out and the story's never starts a fight. So
`shots.mts` counts one frozen frame with them on the screen (old stand-in → new, draws / active meshes): the Battle Royale's summon
66 / 31 → 65 / 32 upright, 67 / 33 → 63 / 31 sideways; the story's camp 72 / 28 → 72 / 28 and 73 / 29 → 62 / 29, Stonebanner 66 / 33 →
66 / 33 and 67 / 33 → 67 / 33, the Stillwarden 62 / 34 → 61 / 33 and 62 / 34 → 77 / 45 (the hub's trees were in that second frame, not in
the first). All inside their rows.

**Flags** (looks only: no hitbox, reach, speed, health, damage, timing or camera moved)
- New: `ROAD_SIZE` pup 1.23, sprout 1.5, strider 1 tall and 1.15 wide (each was 1). The garden keeps its size.
- Stonebanner's stone `#78716c` → `#8f867d` and red `#7f1d1d` → `#b91c1c`, so it reads against dark stone; its shield is strapped to its
  chest (on the arm it swung into the torso).
- Motion, so the bigger bodies stay in their solids and off the ground: a heavy's stride 0.5 → 0.3 rad with flat feet, its breath 2 % →
  0.8 %, its banner's sway 0.12 → 0.07 rad; the skitter's hop 0.18 → 0.10 of its height.
- The sprout's body trails its actor by up to 0.46 m in mid-hop (0.38 before): its feet plant, and a bigger body takes a longer hop.
- Tests: the two that pinned the switches at 0 now pin 1 and set 0 themselves to check the old stand-ins;
  `storyPhonePerf.test.ts`'s join test asks for the primitives it is about. None loosened.

## field-perf (2026-12-23): the other field and court modes back inside their phone rows

football-perf found the same drift in the other field modes. This lane measured it again (phone tier, both ways up, seed 7, the worst frame
of 3 runs) and fixed it with football's two tools and one more, on the phone tier only. No budget row was raised, and no feel or gameplay
number moved. Desktop is untouched: every switch asks for `felTier === 'mobile'` first.

`perf.fieldPhoneSet` 0 -> **1 (ships)**, worst of 3 (derby and volleyball upright at 0: worst of 2). Budgets in brackets, bold = over its row.

| Mode (draws / meshes / particles) | upright 0 -> 1 | sideways 0 -> 1 | worst shadow draws, sideways |
|---|---|---|---|
| `penalty` (98 / 44 / 47) | 85 / 40 / 40 -> 79 / 30 / 38 | 93 / **48** / 40 -> 83 / 34 / 40 | 7 -> 7 |
| `tennis` (138 / 59 / 36) | 120 / 54 / 30 -> 96 / 32 / 30 | 132 / **63** / 30 -> 103 / 38 / 29 | 30 -> 7 |
| `baseball` (214 / 93 / 0) | 182 / 65 / 0 -> 97 / 26 / 0 | 211 / 93 / 0 -> 105 / 28 / 0 | 80 -> 8 |
| `who_scene_it` (80 / 33 / 0) | 45 / 24 / 0 -> 38 / 12 / 0 | **82** / **39** / 0 -> 80 / 27 / 0 | 6 -> 6 |
| `derby` (344 / 123 / 0) | 191 / 77 / 0 -> 118 / 48 / 0 | 319 / **126** / 0 -> 232 / 64 / 0 | 73 -> 12 |
| `volleyball` (242 / 92 / 46) | 174 / 68 / 38 -> 129 / 67 / 38 | 217 / 86 / 38 -> 166 / 85 / 38 | 60 -> 11 |
| `aeroaces` (161 / 69 / 0) | 110 / 64 / **26** -> 70 / 28 / **69** | 118 / **95** / **26** -> 72 / 49 / **69** | 33 -> 15 |
| `golf` (192 / 93 / 0) | 118 / 67 / **10** -> 117 / 66 / **10** | 138 / 75 / **10** -> 138 / 74 / **10** | 36 -> 36 |
| the tiebreak the page plays (88 / 38 / 12) | **124** / **56** / **29** -> **92** / 30 / **29** | **130** / **63** / **29** -> **102** / 34 / **29** | 30 -> 7 |

Who Scene It sideways is at its limit of 80 draws with nothing to spare.

**Why they were over.**
1. *The still set, a mesh a piece* (penalty, tennis, tiebreak, Aero Aces, Who Scene It, derby in one run of three, and baseball at its limit). Merged by material with
   football-perf's `scene/staticSetMerge.ts`, one draw a look.
2. *The shadow map redrawn whole.* The ball, landing rings and planes counted as scenery, so the first showing or move of one drew every still
   caster again in that frame. They are shadow movers from the start now.
3. *Two skies.* The harness hangs its backdrop dome before the venue builds its own, smaller and opaque one round the camera, so the dome was
   drawn and never seen. It is hidden while the venue sky covers it (basketball's `perf.coveredSkyOff`, for these modes).

**What does not hold.**
- *Golf's shadow redraw stays* (36 in one frame): the aim line reaches past the shadow map's frozen edge, another cause than the one above. Its
  draws are well inside the row.
- *The tiebreak.* Its row was measured on `TiebreakMode`, which the page no longer plays; it plays `TennisTiebreakMode` on the tennis court. The
  merge takes 28 to 32 draws off it without a change to the picture and it is still over. Tennis's own row (138 / 59 / 36) would cover it.
- *Particles* in golf, the tiebreak and Aero Aces: only a visible cut brings them down, so it is built and off (below).

**The same picture** (`scripts/probes/field-perf/ab.mts`: one stopped frame drawn merged and in pieces, bodies out, at the phone's own backing,
9 modes, both ways up, 2 or 3 moments each). 0 pixels differ in most; the most is 37 in derby, 11 in baseball, 10 in tennis, 2 in Aero Aces, out
of about 3 million, on far edges. What the check caught on the way: scanned shells round differently when baked and are left out; draw order decides
between two pieces at one depth and is kept; and the next point.

**Found, not fixed (desktop too).** A kit model placed both plain and tinted shares one geometry, and Babylon keeps the copies' places on the
geometry, so the last upload wins and the other set is drawn at its places. In Aero Aces some authored rocks and pines are never seen where they
were put. The merge keeps to what is really drawn, so nothing changed. Fixing it would show rocks the owner has not seen.

**`perf.golfPhoneFx` and `perf.fieldPhoneFx` (0 to 1, both ship 0: the owner's call).** One run each at 1:

| Mode (budget) | live particles, `fieldPhoneSet` 1 | with its cut at 1 |
|---|---|---|
| `golf` (0) | 10 / 10 | 0 / 0 |
| `aeroaces` (0) | 69 / 69 | 0 / 0 |
| the tiebreak (12) | 29 / 29 | 10 / 10 (its draws stay over: 92 / 102 of 88) |

Golf loses about 8 faint dots round the ball in flight and the sparks through a ring; its drawn shot line stays. Aero Aces loses its speed and boost
streaks, sparks, dust and confetti. The tiebreak keeps a shorter ball trail and about a third of the sparks off a strike.

**Flags.** With the switch on a seeded run plays out differently (building a merged mesh draws from `Math.random`), so particle counts move between 0
and 1: Aero Aces reads 0, 26 or 69 by run. Nothing about the play changed.
No CPU gain is claimed. Frame times drifted by a third with how busy the machine was; back-to-back in one build, volleyball
and golf read the same with the switch on and off (two pairs each). assumption: fewer draws is cheaper on a phone; it was measured on a software renderer.

## play-fixes, 2026-12-23: four play bugs, and four modes inside their phone rows over a whole game (group "Perf · play phone", lane/play-fixes)

**Four bugs lane grade-c found.** Each was seen happening first, and each has a test that fails on the old code.

| Mode | What was wrong | Why | Now |
|---|---|---|---|
| Soccer | A parried rainbow flick said to hit the ball again, and A did nothing | The ball was past the striker in under 0.3 s, and he was still in the air | It takes 0.5 s to reach him and he is on his feet: 6 of 6 hit again on the page, 0 before |
| Velocity Kart | After a hit, a held throttle crept at 1 to 3 m/s until let go | The hit's slow-down was written into the held input itself, every frame | The slow-down is its own number and ends with the spin: back to 26 m/s |
| Carnival | SLAM RUSH always said NO PLAY | The trigger, its only control, was not counted as playing | A trigger pulled past 0.15 counts |
| Football | The end card gave two yard counts | One line read the last play's gain, the others the drive's | The drive's yards everywhere. Nothing scored, saved or targeted reads the other |

**Flags.** A parried flick's return: 9 m/s → its distance over 0.5 s, at most 9 (`Breakaway.counterSpeedFor`); every other parry keeps 9.
The striker stops on that parry. A on a loose ball after a parry is always the OVERDRIVE (a flick or a curler could take it before).
`PLAY_TRIGGER_MIN` 0.15 is new (assumption: past a trigger's resting noise). The Kart's 30 % drive while spinning is the old number, named.

**Grades** on the real page. Good play: penalty 91.8 A, 76.7 B, 76.7 B; carnival A+ three times; nobody playing: 21.8, 0 and 30, all F.
Kart, six seeds, old code → new: 80.9 B+ on 3, 7, 11, 13 for both; seed 5 65.0 C+ → 80.9 B+; seed 9 69.4 C+ on both. A good kart run that goes
wide still misses B, as before; its off-road share does it, not the throttle.

**Which phone rig is right.** Both are. They agree on tier, knobs, picture size and orientation. `_perf-sweep.mts` starts reading a
second after START and leaves out its first 30 frames; the grade rig counts from the press. Football's 286 was ONE frame, the third after
START: the floodlight's lamp faces turn to the camera, the shadow cache read that as scenery moving, and re-drew every still caster (122
draws). The rule used from here: count from the press, since the phone draws that frame too. Upright read 187, not grade-c's 304.

**The fix, one for all four modes.** Football's own two tools (`staticSetMerge`, shadow movers), pointed at the skatepark, the kart course,
the trick gauntlet and the fair by `lib/babylon/modes/playPhoneSet.ts`. Football only needed its lamps named as movers.

Worst single frame of a whole game, draws / active meshes. Before is one run; after is the worst of 3 (seeds 7, 3, 11), counted from START.

| Mode (row) | Upright | Sideways |
|---|---|---|
| Football (221 / 62) | 187 / 48 → 164 / 48 | **286** / 56 → 210 / 56 |
| Skateboarding (317 / 98) | **324 / 119** → 178 / 64 | **374 / 181** → 225 / 89 |
| Velocity Kart (388 / 80) | 253 / **116** → 152 / 60 | 263 / **146** → 169 / 78 |
| Carnival (255 / 71) | **278** / 63 → 176 / 41 | **313 / 82** → 201 / 55 |

People and texture memory were inside every row and did not change. The Kart's 78 of 80 is the thin one: 18 balloons, 7 gates and 5 riders'
gear are most of it, all of them things that move or change colour.

**Pictures.** One frozen frame drawn both ways, the phone's own pixels, 17 moments: the set differs in 0 to 121 of 1.3 million pixels, single
dots on far edges (`scripts/probes/football-perf/ab.mts`, now with `MODE` and `FEEL`). Desktop never mounts it.

| Knob | Ships | What it does |
|---|---|---|
| `perf.playPhoneSet` | **1** | Phones: the still set of these three modes merged, their boards, karts and balls shadow movers |
| `perf.playPhoneFx` | 0 | Phones: no live particle in these three modes. A visible cut, so the owner's |

**Still over: particles.** The three rows allow 0 and football's 12. Live at once: football 199, skateboarding 429, Kart 330, carnival 1524
(the trophy's confetti). Only a cut the owner would see brings that inside: `perf.playPhoneFx` 1 and `perf.footballPhoneFx` 1. With the first
at 1, one run each way read no live particle in all three modes.

**Soccer (98 / 44)** went over on this lane's own branch, 115 / 40 upright and 121 / 46 sideways, on one frame just after START. Lane field-perf's
`perf.fieldPhoneSet` covers it: 85 / 37 and 86 / 37 over a whole game (measured on that lane's branch, not on the merged tree).

### models-q: the LOD pictures, the onlookers' phone rows, and the shadow rival in your own look (lane/models-q, 2026-12-23)

What lane/models-p left. No tuned feel number, gameplay number or budget changed; desktop is unchanged.

| Knob | Ships | Why |
|---|---|---|
| `perf.autoLodRows` | **0** (unchanged) | the pictures fail: the lighter files can be told apart at play distance, and the face close up is further from desktop than today's phone file |
| `perf.crowdPhoneCastNow` | **1** (from 0), in 14 modes | no measured phone row went up on shadow draws because of it; it rules out the load where an onlooker keeps casting (the Dunk upright, 8 shadow draws a frame instead of 6) |

**1. `perf.autoLodRows`: the same-frame pictures** (`scripts/probes/models-q/`: `build-site.mjs`, `ab.sh`, `lod-ab.mts`). The real mode is
loaded once per file on the phone profile (390×844 and 844×390 at DPR 3, full resolution, seed 7), stopped at game second 3, and the first load's bones,
ball and camera are put on every other load. Every body is the one the mode built, with its file's own geometry, maps, hair fit, masks
and merge. **Control:** today's file loaded a second time. PSNR of the player's face at 0.9 m (higher is closer):

| Mode | View | Today's file, loaded again | Today's file against desktop | LOD1 against desktop |
|---|---|---|---|---|
| 1v1 | upright | 52.9 | 53.9 | **24.8** |
| 1v1 | sideways | 52.3 | 56.7 | **28.9** |
| 3v3 | upright | 61.2 | 54.1 | **26.5** |
| 3v3 | sideways | 61.8 | 61.4 | **32.2** |
| Dunk Duel | sideways | 60.6 | 48.7 | **41.7** |
| Volleyball | upright | 68.3 | 51.6 | **31.8** |
| Volleyball | sideways | 50.9 | 50.0 | **33.9** |
| 3-Point | upright | 67.3 | not shot | **22.5** against today's file |
| 3-Point | sideways | 56.0 | not shot | **28.6** against today's file |

Left: the Dunk Duel upright, and 3-Point's desktop side (the rig's START press paused those loads). They cannot turn the verdict: every cell
shot fails. The 1v1 rival close-ups are not used (their camera drifted between loads).

- **Close up it is worse, not no worse.** Today's phone file is all but the desktop file; the LOD1 file moves the hair on the head
  (the hairline sits higher and the back of the head is covered).
- **At play distance the bodies can be told apart.** The player's hair differs from behind, a rival's collar and sleeves fold differently
  and tear, and shoes and headwear break up. A 3v3 rival close up on LOD2 loses most of his hair: the scalp comes through it.
- This corrects models-p's note above that the 3v3 bodies match: its two shots were not the same frame.
- The rows still hold (above) and the memory saving is real (41 to 73 MB). What would make it shippable is a new LOD build that keeps the
  scalp under the hair and the garment edges closed. Not done here: it rewrites files under `public/models/`.
- **Finding, not changed:** today, on the phone and on desktop, the guest player's hair leaves a bald patch at the back of the head (the
  skull comes through the hair mesh). The LOD1 file happens to hide it.

**2. `perf.crowdPhoneCastNow`: the phone rows** (`scripts/probes/models-p/rows.sh` with its `sweep.mts`, `IDLE_REAL_MS=3000`; 0 and 1 side by side in the
same hold; one run a side; worst frame as draws / active meshes / shadow draws, one figure = the same on both sides; texture MB equal on both sides, two figures = upright and sideways):

| Mode | Row limit | Upright, 0 → 1 | Sideways, 0 → 1 | Texture MB |
|---|---|---|---|---|
| Skateboarding | 317 draws, 98 meshes, 255 MB | 142/84/15 → 143/85/15 | 192/118/15 → 193/119/15 | 172 |
| Dance | 226 draws, 76 meshes, 134 MB | 103/39/4 | 183/58/4 | 96 |
| Snowboard Slalom | 227 draws, 120 meshes, 173 MB | 172/114/4 → 172/113/4 | 203/115/4 → 203/114/4 | 153 |
| Big Air | 214 draws, 101 meshes, 118 MB | 139/88/58 | 191/97/58 | 106 |
| Surf | 184 draws, 92 meshes, 210 MB | 150/75/6 | 160/85/6 | 136 |
| Golf | 192 draws, 93 meshes, 183 MB | 118/67/36 | 139/75/36 | 103 |
| Home Run Derby | 344 draws, 123 meshes, 177 MB | 188/77/76 → 191/77/79 (typical shadow 15 → 18) | 319/118/73 | 151 |
| Velocity Kart | 388 draws, 80 meshes, 284 MB | 251/67/160 → 252/68/160 | 261/78/160 → 262/79/160 | 117 |
| Brain Brawl | 370 draws, 130 meshes, 179 MB | 127/55/20 → 162/55/55 | 312/111/54 | 91, 149 |
| Dunk | 155 draws, 81 meshes, 220 MB | 106/58/38 (typical shadow 8 → 6) | 162/78/38 → 161/78/38 | 203 |
| 1v1 | 126 draws, 69 meshes, 156 MB | 86/45/7 | 98/53/7 | 133 |
| 3v3 | 208 draws, 98 meshes, 174 MB | 186/72/15 | 187/73/15 | 170 |
| Dunk Duel | 172 draws, 100 meshes, 219 MB | 107/66/10 | 145/85/7 | 183 |
| 3-Point | 264 draws, 103 meshes, 173 MB | 155/68/30 | 235/96/21 | 162 |

- **The Dunk's 8 → 6 depends on the load.** At 0 an onlooker sometimes keeps casting for good and sometimes does not: a second pair on the shipped
  build read 6 on both sides. 1 rules the bad load out; it is not a steady saving. That pair also held for the slalom (172/114/4 on both sides).
- **It ships by a list** (`CROWD_PHONE_CAST_ROWS` in `CrowdLod.ts`), one name per mode measured. **Not listed, so as before:** the fight modes
  (`karate`, `karate_vs`, `mixedcombat`; lane/fight-b was changing them) and the Coast's zone towns. The slalom is listed by its scene's name, `snowboard`.
- **The Derby's 15 → 18 is not the knob.** With the order swapped, 0 reads 18 as well, twice, and so does an unrelated knob: the body merge
  gives a body up when its shaders are not ready in time, and on this busy machine it did so 3 to 6 times a run.
- **Brain Brawl's 20 → 55 is not the knob.** It is one frame that re-bakes the still shadows. Two repeats read 162/55/55 on both sides.
- **One more draw and mesh in Skateboarding and Velocity Kart is the player's name badge**, shown or not by load timing: kart shows it at 0 too.
- **Finding, not changed: two rows are over their limit sideways already at 0.** Skateboarding draws 118 meshes at worst (limit 98, set on an
  upright row) and the Dunk 162 draws (limit 155; it read 129 on 2026-12-05). No limit was raised.
  Every row here was read before lane/play-fixes (#869) and lane/field-perf were merged in; both change phone rows, Skateboarding's among them.

**3. Chapter 2's shadow rival wears your own look** (`story.ch2` stays 0; no story text changed). `CharacterLibrary.spawn` takes `playerLook`: the
player's own file, Closet look and accessories on a second body with its own copy of every material. `core/mirrorLook.ts` drains it to grey in the shader (assumption: ×0.8 brightness, so it
reads as a shadow of you) and keeps it out of the shadow map. Proof: `scripts/player-mirror-tests.ts` (a Closet look on both tiers, a guest, and a
control that must fail), and `scripts/probes/models-q/shadow.mts` in the real story page, upright and sideways: with both on screen all 19 of the
player's parts keep their material, colour and maps, the body merge keeps the same groups, and no material is worn by both.
- **A bug fixed on the way:** a material carrying the hair coverage, the character ramp or the cyan rim could not be copied (the three
  plugins were not registered with Babylon), so a second body that needed a copy failed to spawn. Registered.

## play-fixes-b, 2026-12-24: the keeper's save, scenery drawn where it was put, the tiebreak's phone row (lane/play-fixes-b)

| Knob | Ships | What it does |
|---|---|---|
| `soccer.keeperFullPath` | 1 | The breakaway: the keeper off his line saves whatever crosses his hands at any step of the ball's flight. 0 = asked once a frame, as before |
| `art.tintedPlacesOwn` | 1 | A kit model placed both plain and tinted stands where each copy was put: about 390 rocks and pines appear along Aero Aces' canyon, glacier and volcano. Read when the mode loads. 0 = as before |

**The save.** The ball flies in 240ths of a second, 4 steps to a frame at 60 a second and 8 at 30. The save was asked once a frame, about the
last step only, so a ball that crossed him in an earlier step went through him. Counted on the real mode over 1200 seeded breakaways each way
(`penaltySavePath.test.ts`, `KEEPER_SEEDS=1200`):

| | shots | crossed him inside his reach | stopped before → after | went through before → after | goals before → after |
|---|---|---|---|---|---|
| 60 a second | 818 | 475 | 109 → 475 | 366 (77 %) → 0 | 383 → 317 |
| 30 a second | 821 | 471 | 53 → 471 | 418 (89 %) → 0 | 387 → 317 |

Most of the ones that went through were still called saved at the goal line; 66 and 70 of them went in. None is saved outside his reach. His
reach, dive, reads and timing are the same numbers. **Performance Grade** on the real page (grade rig, seeds 7, 3, 11, and 5, 9, 13 for good
play): the same letter, score and goals at 0 and at 1 in every run. Good play B+ A- A- B A+ B (22 goals from 31 shots over six games), leaning
on the stick F, nobody playing F. A player who puts the ball where he is not scores as before; one who hits him no longer does.

**The scenery.** A tinted copy of a kit model is a clone of the plain one and shares its geometry, and the engine keeps the copies' places on the
geometry: the last of the two to upload won, and the other was drawn at its places. `scripts/probes/play-fixes-b/survey.ts` walked 33 sets (every
authored venue, the five Aero Aces courses, the seven kart courses, the snow): three were wrong, Aero Aces' canyon, glacier and volcano, where
the whole near band of the models the far band also uses was never seen. What appears stands outside the flight corridor and is let into its slope (a pine's trunk
all the way, a rock 0.6 of the drop under its low side); 35 stepped spires on the steepest walls (33 canyon, 2 volcano) are left out, because let
in they read as loose shards. What was already on screen keeps its place, and on desktop its colour; on phones some of the volcano's far rocks
go from pale to the dark basalt desktop already showed. Worst frame of a 6 s run on a phone, draws / meshes, row 161 / 69:

| | upright before → after | sideways before → after | shapes in memory, phone | desktop |
|---|---|---|---|---|
| canyon | 71 / 29 → 68 / 27 | 70 / 49 → 69 / 47 | 20.1 → 19.0 MB | 8.5 → 8.6 MB |
| glacier | 82 / 47 → 70 / 34 | 86 / 65 → 73 / 51 | 15.6 → 20.3 MB | 8.6 → 8.6 MB |
| volcano (8 fixed places, not a run) | 46 / 20 → 45 / 20 | 71 / 54 → 71 / 54 | 23.8 → 23.8 MB | 11.8 → 11.9 MB |

Textures are the same. Live particles read 26 to 69 both ways, over the row's 0 as before (`perf.fieldPhoneFx`). `perf.fieldPhoneSet` merges the new places
right: merged against pieces, 12 moments, at most 5 pixels apart by 1 of 255. The volcano never leaves loading in the row sweep's own clock, at 0 or at 1; it loads and
plays in the picture rigs. **Same fault, not fixed here (the Adventure lane's file):** `lib/babylon/adventure/world/dress.ts` draws the Chapter 1 hub's 13 grass,
bush, rock and oak placements at the first world's places.

**The tiebreak's phone row** (no knob). `mobileBudget.json` `tiebreak` is now `tennis`'s own row: draws 88 → 138, meshes 38 → 59, texture 63 → 170 MB,
particles 12 → 36, bodies 3 → 3. The old one was measured on `TiebreakMode`, which no page mounts; `/play/tiebreak` redirects to the tennis page
and plays `TennisTiebreakMode` on tennis's court. Measured there: 92 draws / 30 meshes upright, 102 / 34 sideways, 29 particles, 58 MB: inside.
`mobileBudget.test.ts` holds the two rows equal and the page to that mode. `perf.fieldPhoneFx`'s cut for the tiebreak (10 particles) was made for the
old 12 and is no longer needed there; it still waits at 0.

## fight-b: the horde inside its phone row, the bars and supers in four more fights, the horde's grade (group "Combat · phone", lane/fight-b, 2026-12-23)

Owner 2026-12-17: combat gets health and energy bars plus specials, finishers and ultimates; the Performance Grade in all modes, fights
included. **No row was raised. No feel number moved**: the horde's live cap on a phone is still 10, and the AI, hitboxes, timing and damage
are untouched (`combat/hordeBody.test` and `combat/fightPhone.test` hold it). Every `perf.*` switch below is the phone tier only; a desktop
draws exactly as before. Constants in `lib/babylon/combat/fightPhone.ts` and `supers.ts`.

| Knob | Ships | What it does |
|---|---|---|
| `perf.hordeBakedBody` | **1** | Each horde agent and each onlooker at the ring is ONE mesh on its own skeleton: skin, kit, hair, eyes and accessories joined, their colours read out of their maps into the vertices, one shared material (`combat/hordeBody.ts`). One draw, one ink draw. The hit flash, stagger, KO, lit edge and shadow all work on it. **Look cut**: the shirts lose their prints and numbers, and skin is a little darker; a face is softer close up. A reused agent's shirt shows this wave's colour alone (built from parts it keeps the last wave's faint glow, so blue over green reads teal; left as it was on a desktop). |
| `perf.hordeFullNear` | 0 | How many of the nearest agents keep the full body. 1 costs about 10 meshes and broke the row sideways (78 against 72). |
| `perf.hordePhoneBodies` | **1** (was 0) | The agents load their lighter body file. Needed for the texture row: 115 MB without it, 98 allowed. **Look cut**, small once baked. |
| `perf.fightPhoneOneFx` | **1** | The chi auras, floor pools and shock rings are one mesh, the slam's cracks another (`combat/fightFxOne.ts`). The same look. |
| `perf.fightPhoneFold` | **1** | The venue's flat-coloured pieces that share a surface are one mesh: the wooden structures, the pines and rocks, the twin lamps (`combat/fightSetFold.ts`). The same look but for the light rig's floor glow (6 % of a colour), which a join averages. |
| `perf.fightPhoneTight` | **1** | Karate VS, Showdown and the horde: smoke, chunks, afterimages and glitches take only the particle room a blow leaves. The horde's chi motes 40 → 5. In Showdown a new blow puts out what is left of the last one's star and ring. **Look cut.** |
| `perf.adventurePhoneStreaks` | **1** | The Adventure yard: speed streaks at most 10 (were 300), grind sparks 5 (were 140), hit sparks 9 together (one hit threw 32). **Look cut.** The story keeps its own caps. |
| `perf.brPhoneSet` | **1** | The battle royale: the island's still pieces are one mesh a surface, a rival out of view is not skinned or drawn, and at most 480 particles are alive (the row is 591, 942 were measured). **Look cut**: fewer sparks in a crowded fight. |
| `perf.brBakedBody` | **1** | The battle royale's rivals are one mesh each, as the horde's agents. You keep your full body. **Look cut**, close up only. |
| `combat.supersShowdown`, `.supersKarateVs`, `.supersKarate`, `.supersAdventure` | **1** | The bars and the three supers in that mode, desktop and phone. Adventure is the yard and the story. |
| `combat.supersAdventureBr` | 0 | Its row counts four people, and a crowded fight shows more, with or without supers: see below. |
| `perf.gradeKarateEndless` | **1** | The horde's end card and grade. |
| `combat.hordeStandUp` | **1** | A horde agent whose body is used again in a later wave stands at full height. Before, on the shipped build too, it fought waist-deep in the floor (its knockdown had lowered its hips). Looks only (`combat/hordeReuse.ts`). |

`perf.hordePhoneCrowd` and `perf.hordePhoneSet` (no onlookers; no scenery past 25 m) stay **0**: they were not needed.

**The rows, worst of 3 seeds (7, 8, 9), a super fired every 2.4 s** (the rig of "fight-perf" above, `PAD=supers STAGE_SUPERS=1 SECS=20`).
Draws / meshes / bodies / texture MB / particles, upright · sideways; bold = over.

| Mode | Row | Before | Now, supers on |
|---|---|---|---|
| Karate horde | 185 / 72 / 16 / 98 / 24 | **289 / 94** / 7 / **115** / **32** · **308 / 97** / 8 / **115** / **29** | 134 / 59 / 16 / 75 / 17 · 140 / 65 / 16 / 75 / 19 |
| Showdown | 99 / 51 / 3 / 86 / 23 | **103** / 47 / 2 / 74 / 22 · **106** / 49 / 2 / 74 / 22 | 97 / 42 / 2 / 76 / 20 · 97 / 48 / 2 / 76 / 20 |
| Karate VS | 162 / 63 / 8 / 256 / 5 | 110 / 49 / 6 / 104 / **11** · 133 / 60 / 6 / 104 / **9** | 116 / 51 / 6 / 105 / 5 · 137 / 61 / 6 / 105 / 5 |
| Adventure yard | 83 / 34 / 2 / 122 / 24 | 62 / 28 / 1 / 23 / **65** · 70 / 28 / 1 / 23 / **65** | 53 / 26 / 1 / 23 / 10 · 58 / 26 / 1 / 23 / 10 |
| Adventure story | 86 / 52 / 8 / 48 / 80 | not measured with supers | 79 / 39 / 1 / 30 / 48 · 79 / 39 / 1 / 30 / 48 |
| Battle royale (supers ship 0) | 104 / 41 / 4 / 203 / 591 | 92 / **44** / 4 / 127 / 174 · **109 / 49** / 4 / 127 / 273 | 90 / 36 / **6** / 147 / 504 · 88 / 35 / **6** / 147 / 501 |
| Duel (its supers shipped before) | 213 / 92 / 3 / 60 / 35 | 94 / 42 / 2 / 54 / 32 · 99 / 44 / 2 / 54 / 32 | 109 / 38 / 2 / 56 / 32 · 113 / 41 / 2 / 56 / 32 |
| Mixed Combat (the same) | 160 / 62 / 8 / 232 / 0 | 97 / 54 / 6 / 102 / 0 · 122 / 53 / 6 / 102 / 0 | 109 / 53 / 6 / 104 / 0 · 134 / 54 / 6 / 104 / 0 |

"Before": the horde with every phone knob here at 0 and the same supers staged, seed 7; the battle royale the same with no super, seed 7; the
others fight-perf's run with supers on (its step 2, one run). Pictures: the lane report.

**What made the difference, for the next lane.** (1) A full agent is about 14 draws; baked it is 4 with its shadow. (2) A pickup, a shock
ring, a late join or a far stand-in that the shadow cache takes for scenery re-bakes every still caster in one frame, 24 to 50 draws: mark it
a mover, or keep it out. (3) The light rig puts a new mesh into the shadow map a task after it is made. A breakable that goes does the same: Showdown's gate (121 draws in one frame on a row of 99, now a mover). (4) The rig also lifts every material
by 6 % of its own colour, so a test for "does it glow" must allow for that.

**The battle royale: what overran, and what is left.** Sideways it read 109 draws and 49 meshes without a single super. Two causes: the far
rivals' stand-in shapes were taken for scenery, so each of their steps re-baked every still shadow (22 to 26 draws in one frame), and each
rival near the camera drew 5 to 9 meshes. Both are fixed, and draws, meshes, texture and particles now hold with a super fired on three
seeds. The people count does not: the row allows 4, and seed 7 shows 6 (five rivals close by); seed 8 did too on a run without supers. A super adds none of them. So the supers
stay 0. Two ways to turn them on, both the owner's call: let the fourth and later rival in view wear the plain stand-in at any distance (a
visible cut), or let the row count 6 people now that each rival is one mesh instead of 5 to 9.

**The horde's grade.** The rig's bot now plays it: it moves, dodges the read, chains blows, spends its meter and shops between waves
(`scripts/probes/grade-rig/bots.page.js`). Good play on seeds 7 to 11: B 80, A- 88, B 75, A+ 97, A- 87. Nobody playing: F every time (23, 14, 14,
23, 23). No weight and no gameplay number was touched. One oddity, left alone: the Knockouts part counts the ally's knockouts, so it can read
full with nobody playing; the other parts hold that run at F.

**A super's camera in the adventure family** (`combat/superCut.ts`). The cut was written for a flat ring at height 0; on a ramp or a roof it
looked at empty ground, or out of a wall. It now stands at the fighters' height and shoots from the side it can see from; with neither side
clear the play camera stays, and the grade, the lines and the hit-stop still play. The ring modes are exactly as before.

**Numbers moved, all phone only, all looks** (from, to, why): the horde's chi motes 40 to 5 (24 particles allowed); the yard's speed streaks 300
to 10, grind sparks 140 to 5 and hit sparks 32 to 9 (24 allowed in all); the battle royale's particles 900 to 480 (591 allowed); `perf.hordePhoneBodies` 0 to 1 (98 MB allowed, 115 measured); a new blow in Showdown puts out the
last one's star and ring (Showdown read 101 to 103 draws against 99). `assumption:` 0.5 of a piece's 6 % glow goes into its baked colour; matched
by eye on a stopped frame, and the baked skin is a touch less pink and an arm sleeve less bright than the full body's.

**What a player sees on a phone.** In the yard: clearly fewer speed streaks while running, and a hit throws a few sparks in place of a spray.
On the island: next to nothing while running (the particles cut are mostly other people's fights far off); a rival right beside you has a
plainer shirt. In the story: no cut, only the new bars.

**Thin margins.** Showdown holds by 2 draws, on the first build of the day it read 100 sideways once. A new effect there needs room made first.

## scenery-seat, 2026-12-24: scenery that stands on the ground, the hub's own trees (lane/scenery-seat)

| Knob | Ships | What it does |
|---|---|---|
| `art.scenerySeat` | 1 | Aero Aces: every rock, tree, lamp and flag tower stands on ground it could stand on. Read when the course loads. 0 = as before |
| `art.dressPlacesOwn` | 1 | The Adventure: each world draws its own grass, rocks and trees. Read when the props load. 0 = as before |
| `perf.dunkPhoneSet` | 1 | Phones, the Dunk: the still set is drawn by a few meshes; the take-off mark never re-draws the still shadows. Read when the mode loads. 0 = as before |
| `perf.crowdInkHold` | 1, then 2 (`lane/dunk-row`, below) | Phones, the Dunk: 1 = an onlooker past 14 m never keeps an ink line put on late. 0 = as before |
| `perf.crowdPhoneCastNow` | 1 (unchanged) | Now also in `karate`, `karate-vs`, `mixedcombat` and `coast_zone` |

**Aero Aces scenery** (`racing/aeroScenery.ts`). Half the canyon's and the glacier's pieces were put on walls up to 77 degrees steep: whole trunks
showed and rocks hung in the air. Each piece is now seated on the terrain the player sees. One on gentle ground stays; one on ground too
steep slides to the nearest place it could stand (the foot of the wall, a ledge, the rim), out of the corridor, the lava tube and the
arches' feet. Rocks and grass lie to their slope; trees and towers stand upright. The same for every player.

| Course | Pieces | Stayed | Slid | Farthest | Left out |
|---|---|---|---|---|---|
| Canyon | 425 | 178 | 247 | 36 m | 0 |
| Glacier | 403 | 170 | 233 | 24 m | 0 |
| Volcano | 435 | 311 | 124 | 78 m | 0 |
| Island | 101 | 93 | 8 | 24 m | 0 |
| City | 19 | 12 | 7 | 6.5 m | 0 |

`assumption:` the limits are 30 degrees for plants and lamps, 36 for rocks, 18 for stepped spires and 48 for flag towers; a rock may shrink to 0.6 of
its size where the foot of the wall is narrow; a tree or spire over 6 m keeps 14 m off the corridor. The test holds every piece to its limit, to 0.12 m
of gap, to half its height showing, and out of the corridor (0.35 m of slack). **What a player will notice:** the walls of the canyon and the
glacier are bare now, with the trees and spires along the rim and the towers at the foot. A tower slid from the wall stands lower than it did.

Phone row (161 draws / 69 meshes), worst frame of 6 s, before -> after: canyon 62 -> 61 / 17 -> 16 upright, 62 -> 61 / 21 -> 20 sideways; glacier 64 -> 63 /
23 -> 22, 64 -> 64 / 25 -> 25; island 62 / 20 and 62 / 26, city 62 / 24 and 63 / 30, both unchanged. The volcano never loads in the sweep's own clock; at 18
fixed places its draws and meshes are the same number for number. Textures are the same. Live particles read 26 both ways, over the row's 0 as
before (`perf.fieldPhoneFx`).

**The Adventure's hub** (`world/dress.ts`). World 1's props were clones on the hub's shapes, and the engine keeps the places on the shape, so 13 of the
hub's 17 props were drawn hundreds of metres away, among World 1's. Desktop now shows the hub's two oaks, its grass, bushes and rocks. A phone
already had them right, because its hub is folded into one mesh from each prop's own places. The story's phone row (86 / 52 / 80 / 48 MB) with
the hub's three sides added to the sweep: 66 / 39 / 48 / 30 before and after, upright and sideways.

**The city** was checked for the same fault on the running mode, desktop and phone: 16 and 25 thin-instanced sets, no two on one shape. Nothing changed.

**The Dunk's phone row, sideways** (155 draws / 81 meshes / 220 MB), whole attempts, seeds 7, 3 and 11, worst frame of each:

| Seed 7, 3, 11 | Draws | Meshes | MB | Particles (row 12) |
|---|---|---|---|---|
| Before | 174, 164, 174 | 83, 84, 83 | 203 | 12, 14, 12 |
| Measured on `8052d67f` | **161, 161, 165 (over by 6 to 10)** | 76, 76, 76 | 203 | 14, 10, 12 |

Three causes. (1) The take-off mark was taken for scenery: its first showings re-drew every still shadow, 31 draws a frame, three frames running
(gone). (2) One or two of the five onlookers in every run stood 16 to 30 m away with an ink line the 14 m rule had already taken off: the ink pass put
it back a frame later (gone). (3) The corner bus and tent land after the shadow bake and joined it later, two more full re-draws (gone, at 2 to 3
shadow draws a frame while they were movers). What was left over the row: the nearest onlooker, 13.3 m away in the slam's close shot, still inked by the rule. `lane/dunk-row`
below takes the rest. The merged set against its pieces in one frozen frame: at most 2 pixels by 1/255, nine moments.

**Onlookers' shadows** (`perf.crowdPhoneCastNow` 0 -> 1), shadow draws in the worst frame, upright / sideways: `karate` 14 -> 14 / 14 -> 14, `karate_vs` 6 -> 6 /
6 -> 6, `mixedcombat` 7 -> 7 / 7 -> 7, the Coast's harbour town 22 -> 18 / 18 -> 18. None rises, so all four are on the list. One run each.

## dunk-row, 2026-12-24: the Dunk's phone row sideways, the last ten draws (lane/dunk-row)

| Knob | Default | What it does |
|---|---|---|
| `perf.crowdInkHold` | 1 -> **2** | Phones, the Dunk: no ink line on an onlooker at any distance. 1 = none past 14 m, 0 = as before. The player, the opponent and the ball keep theirs. |
| `perf.shadowAddBake` | **1** (new) | Phones, the Dunk: a prop that lands after the still shadows were drawn (the corner bus and tent) is drawn over the kept map on its own. 0 = every still shadow is re-drawn for it, 31 more draws on that frame. |
| `perf.dunkPhoneFxCap` | **1** (new) | Phones, the Dunk: a burst that finds 11 or 12 particles up fires only what the row (12) has room for. 0 = it always keeps 2. |

Also: the take-off mark, a flat see-through strip on the court, casts no shadow on a phone (`scene/phoneCasters.ts`).

Whole attempts, worst frame, phone row 155 draws / 81 meshes / 220 MB / 12 particles. No limit was raised.

| Run | `8052d67f` | Now, round 1 | Now, round 2 (`4b142efd`) |
|---|---|---|---|
| Sideways, seed 7 | 161 draws, 14 particles | 152, 12 | **152**, 78 meshes, 12 |
| Sideways, seed 3 | 161, 10 | 148, 10 | **148**, 76 meshes, 12 |
| Sideways, seed 11 | 165, 12 | 148, 12 | **148**, 76 meshes, 12 |
| Upright, seed 7 | not run | 122, 12 | **122**, 60 meshes, 12 |

No frame of any run is over the row; textures 203 MB. Seed 7 is 2 over the 150 this aimed at: the opponent waiting beside the court there has a
haircut with its own ink line and shadow (4 draws), and the opponent keeps its line. The next draws that could go without touching a
player are the onlookers' eyes (2 each, 10 in all) and their headbands and sleeves (9 in all); neither is changed.

The same frozen frame, drawn both ways (`SLAM=1` in `scripts/probes/grade-rig/drive.mjs`): the ink line changes a one-pixel edge round the one
near onlooker (1,562 of 1.3 million pixels, 10 draws); the joined shadows against a full re-draw: 0 pixels in six close shots (three with the bus and tent joined;
the ground under the bus is mostly out of those shots); the particle cap removes 2 of 10 confetti pieces.

## hair-fit, 2026-12-24: the hair moves with the head (group "Art · models", lane/hair-fit)

**The report:** the guest player's hair leaves a bald patch at the back of the head, on phones and on desktop.

**The cause.** `creator/hair/build.ts bindAt` shared every vertex of the code-built hair between Head, Neck and Spine2 by its height. The head's
band ran from the neck top less 3 cm up to the chin. On both kit bodies the first is ABOVE the second (male: neck top −6.3 cm, chin −10.8 cm; female
−5.9 and −9.5, from the head joint), so the band was upside down and all 34 styles and both beards were fixed to the **Neck**, none of them to the Head.
At rest nothing shows. The moment the head turns, nods or looks up, the skull comes out of its own hair. In 3v3 the guest's head is turned 20° three
seconds in, and the back of it is bare. The male kit's LOD1 to 3 and the female's LOD2 and 3 have the band the right way up, so far bodies looked right.

| Knob | What it does | At 0 | Shipped |
|---|---|---|---|
| `art.hairFollow` | the code-built hair and beards are bound the way the skin under them is, and by height (the right way up) away from it | the old shares and the old cache key (tested) | **1** |

How (`creator/hair/headSkin.ts`): within 1.5 cm of the skin a vertex takes the Head / Neck / Spine2 shares of the closest point on the body; from
there to 4.5 cm it goes over to its share by height; the head band is at least 3 cm deep; the free end of a beard is the jaw's; a hanging piece
(braids, tails) swings from the joint its root is on instead of always the Neck. No file under `public/models/` changed; style, colour, shape, vertices and
draws are the same, only the weights differ.

**New numbers (assumptions, all four in `headSkin.ts`):** 1.5 cm and 4.5 cm (skin to height), 3 cm (least head band), 0.5 (a chain is the Head's from this share).
**Cost:** once per hairstyle at load: about 14 to 28 ms for the skin's grid; then nothing for a Fade on a phone (15 → 15 ms), and 17 → 57 ms for the
longest hair (Straight) on a phone, 29 → 114 ms on desktop (this machine, Node). Nothing per frame.

**Measured** (`npx tsx scripts/probes/hair-fit/measure.ts --out <dir> --knob 0|1 --tier desktop|mobile`): every body and hairstyle a player or a rival can wear,
109 pairs, on the real files, at rest, turned (60°), bent forward, looking up, and at frame 0.55 of the two-hand dunk with the eyes on the rim. Three readings
in cm²: **poke** = skin above the hair that should cover it (never a style), **bare** = skin covered at rest and open now, **over** = skin open at rest and
covered now. The script checks itself first: a pair known good reads 0.0, the same hair pushed 12 mm forward reads about 255, no hair reads 0.
Worst of the four poses, before → after, desktop files:

| Style | male poke | male bare | male over | female poke | female bare | female over |
|---|---|---|---|---|---|---|
| Space Buns | 415 → 0 | 579 → 0 | 277 → 1 | 396 → 0 | 479 → 2 | 232 → 9 |
| Pigtails | 404 → 0 | 562 → 38 | 280 → 33 | 390 → 0 | 475 → 30 | 235 → 25 |
| Buzz | 406 → 0 | 558 → 1 | 179 → 1 | 384 → 0 | 459 → 0 | 147 → 8 |
| Waves | 421 → 0 | 536 → 2 | 177 → 0 | 400 → 0 | 442 → 0 | 150 → 8 |
| Braided Ponytail | 447 → 0 | 507 → 11 | 178 → 9 | 400 → 0 | 414 → 9 | 152 → 9 |
| Mohawk | 425 → 0 | 508 → 1 | 180 → 1 | 362 → 0 | 417 → 0 | 147 → 6 |
| Durag | 411 → 0 | 522 → 3 | 187 → 4 | 391 → 0 | 424 → 4 | 159 → 7 |
| Frohawk | 476 → 0 | 428 → 2 | 177 → 1 | 391 → 0 | 340 → 3 | 147 → 7 |
| Ponytail | 410 → 0 | 486 → 6 | 184 → 6 | 380 → 0 | 402 → 6 | 154 → 9 |
| Top Knot | 382 → 0 | 503 → 1 | 177 → 0 | 378 → 0 | 417 → 0 | 152 → 7 |
| Taper | 393 → 0 | 461 → 1 | 182 → 1 | 354 → 0 | 389 → 0 | 163 → 8 |
| Bun | 372 → 1 | 470 → 1 | 186 → 12 | 348 → 4 | 378 → 2 | 161 → 17 |
| Afro Puffs | 359 → 0 | 455 → 1 | 176 → 0 | 353 → 0 | 372 → 0 | 150 → 8 |
| Spiky | 356 → 0 | 445 → 0 | 181 → 0 | 328 → 0 | 370 → 0 | 166 → 8 |
| Cropped | 364 → 0 | 436 → 1 | 175 → 0 | 309 → 0 | 361 → 0 | 164 → 8 |
| Hijab | 328 → 0 | 426 → 62 | 231 → 51 | 313 → 0 | 364 → 67 | 200 → 53 |
| Twists | 325 → 0 | 428 → 28 | 245 → 22 | 280 → 0 | 362 → 26 | 201 → 22 |
| Fade | 288 → 0 | 463 → 1 | 181 → 0 | 293 → 0 | 391 → 0 | 146 → 8 |
| Swept | 341 → 0 | 408 → 0 | 181 → 1 | 287 → 0 | 331 → 0 | 170 → 11 |
| Mullet | 339 → 1 | 380 → 4 | 200 → 36 | 299 → 0 | 306 → 8 | 184 → 12 |
| Straight | 302 → 1 | 411 → 17 | 241 → 41 | 292 → 2 | 335 → 16 | 198 → 32 |
| Drop Fade | 346 → 0 | 342 → 2 | 201 → 4 | 320 → 0 | 297 → 0 | 163 → 15 |
| High-Top Fade | 262 → 0 | 421 → 1 | 172 → 0 | 279 → 0 | 371 → 0 | 140 → 8 |
| Locs | 302 → 0 | 376 → 20 | 231 → 22 | 245 → 2 | 298 → 15 | 196 → 14 |
| Box Braids | 265 → 0 | 406 → 37 | 205 → 34 | 244 → 4 | 318 → 23 | 181 → 17 |
| Bob | 279 → 1 | 350 → 18 | 169 → 13 | 291 → 1 | 305 → 12 | 142 → 15 |
| Streaks | 258 → 0 | 304 → 6 | 213 → 23 | 216 → 0 | 238 → 5 | 187 → 26 |
| Wavy | 242 → 4 | 305 → 24 | 205 → 39 | 213 → 3 | 236 → 15 | 175 → 31 |
| Long Layered | 220 → 0 | 282 → 12 | 233 → 53 | 184 → 1 | 213 → 10 | 196 → 52 |
| Cornrows | 220 → 4 | 227 → 22 | 136 → 18 | 230 → 8 | 201 → 19 | 138 → 24 |
| Curly | 140 → 0 | 244 → 36 | 194 → 15 | 81 → 0 | 216 → 16 | 164 → 13 |
| Bantu Knots | 114 → 0 | 191 → 0 | 140 → 1 | 110 → 0 | 169 → 0 | 144 → 9 |
| beard full | 111 → 2 | 184 → 19 | 158 → 33 | 68 → 0 | 150 → 33 | 132 → 16 |
| beard long | 100 → 2 | 189 → 15 | 166 → 35 | 56 → 1 | 150 → 32 | 137 → 21 |
| Headwrap | 45 → 0 | 221 → 2 | 220 → 19 | 39 → 0 | 174 → 2 | 185 → 24 |
| Afro | 31 → 0 | 203 → 1 | 212 → 45 | 26 → 0 | 162 → 5 | 193 → 36 |

At rest every row is the same before and after (poke 0 to 2). The phone files read the same within a few cm² (worst poke 476 → 9, Long Layered).
What is left after the fix is hanging hair that swings and cloth that folds. **One cell got larger: the Hijab bent forward, "over" 13 → 51 cm² (female 10 → 53).** In the
pictures that is the drape staying on the shoulders and the forehead; before, it slid back and left 274 cm² of forehead and temple bare.

**In the running game** (`scripts/probes/hair-fit/{build-site.mjs,hold.sh,shots.mts}`, 3v3, the same frozen frame at 0 and at 1): phone upright: the guest's Fade and the three worst
pairs (Space Buns, Pigtails, Buzz on the male kit), and the female kit bent forward (Hijab, Fade); phone sideways: the Fade. Draws and active meshes are equal at 0 and
1 in every view (guest, as played: 183 draws and 69 meshes upright, 186 and 73 sideways; these are the probe's own counts, not the budget's rows). Desktop: the same four pairs on the male kit, each loaded once at 0 and once at 1 with the game putting the hair on itself, the second load held on the first one's
pose and camera: draws as played move by up to 6 between loads, in both directions (guest 1103 → 1109, Space Buns 1107 → 1103, Pigtails 1114 → 1110, Buzz 1103 → 1103).
Every "after" covers the head from behind, from the front and from the side. Left: one speck of skin, a few millimetres, low on the nape of the guest's Fade on desktop, and one by the covered ear in Space Buns and Pigtails on a phone.
A hairstyle swapped in while a mode is running is not drawn on the desktop, at 0 or at 1; no mode does that (hair goes on at spawn), so it only matters to a probe.

**For the owner's eye, not changed.** The hair that is baked into the model files moves with the head already. Some of it shows a little skin at rest, a thin rim along the hairline
and at the ears, which may be the style (cm²): colt 19, bolt 12, blaze 10, kite 8, sol 7, female bun 6, male bun 6, umber 5, wisp 5, male afro 4, female afro 3, lux 2, quill 2. Colt's is the largest: thin strands with slivers of skin between them at the back. Changing these means
new model files. The owner's own scan was not measured: its hair is part of its one mesh.

## br-online: the battle royale with friends (group "Online play", lane/br-online, 2026-12-24)

| Knob | Ships | Other | What |
|---|---|---|---|
| `net.brOnline` | **0** | 1 | 0: the battle royale is offline only, as it was. 1: a party can start it together (up to 6 people, bots for the rest), and its page has a party button and, with `net.quickMatch` on too, a pickup game for verified adults. |

It ships off because it needs the owner's game server update and a test on real devices first (`docs/BR-ONLINE.md` §6). The panel's
overrides are off in online games, so it is turned on in the code (`lib/net/br/knobs.ts`), not here.

**The phone row, and the supers on.** The people number of the battle royale's row went from **4 to 6** (measured 3 to 6): a match can put six
real people side by side, the mode already showed 6, and each rival is one mesh since "fight-b". No other number of the row moved. With
that, `combat.supersAdventureBr` went from **0 to 1**: the shared bars, the specials, finishers and ultimates in the battle royale, offline too.
Worst frame of 20 s, seeds 7, 8 and 9, a super fired every 2.4 s (`scripts/probes/br-online/rows.sh`), as draws / meshes / people / MB / particles:

| | The row | Upright | Sideways |
|---|---|---|---|
| Offline | 104 / 41 / **6** / 203 / 591 | 94 / 36 / 5 / 147 / 505 | 92 / 37 / 5 / 147 / 500 |
| Online, all six people within a few metres | the same | 81 / 32 / 6 / 145 / 503 | 89 / 35 / 6 / 136 / 560 |

With bots alone (24 matches each) the supers land about 3 times a match and hardly change its length: the middle one is 86 s, from 89, and
68 s from 69 in duos. The margin is thin on particles (31 left). Undo the supers alone: `combat.supersAdventureBr` 0.

## one-look: one look standard for every mode (group "Look", lane/one-look, 2026-12-24)

| Knob | Default | What it does |
|---|---|---|
| `look.oneLook` | **1** | 0: every mode as before. 1: tennis, football, golf, 1v1, 3v3, 3-Point, Tie Break, Home Run Derby, Baseball, Penalty and Sprint wear the shared look. 2: every mode does, to preview one before it joins the list. Set it before a game loads. |

The Dunk, the Dunk Duel, Skateboarding and Karate Versus never change with it. **Looks only:** light, sky, surfaces, contact shadows on phones,
the crowd's clothes, readable boards, clearer glass on the tennis court, and a finished paint on golf's rings and springboard (same size, same
place). No ball, body, camera, clock or hitbox number is read by it or changed.

**Numbers set by eye** (`scene/oneLook.ts`): on the night field, fill 0.45 → 0.68, key 2.25 → 2.7, exposure 1.0 → 1.14 and edge light 1.6 → 2.2
against the first wave's night rig, because players on a dark pitch stood out less than before without it. Tennis glass keeps 14 % of its milk.
The audit, the pictures and the rollout list: `docs/ONE-LOOK.md`.

**On the sunset courts** (1v1, 3v3, 3-Point; `scene/oneLookCourt.ts`; the Venice court only) the sky, grade and bloom stay their own. By eye: sun 2.4 → 2.7
and lower, colour `#ffb473`; fill 0.75 → 0.68 in the sky's rose; the air night blue → `#e3a08d`, 0.008 → 0.0023; the sea near black → teal.

**The players' light** (owner, 2026-12-24): `look.bodyFormLight` **0.3 → 0.6** in every mode. The Physics Arena keeps 0.3 until the knob is moved. It costs
nothing: the same light and the same image light, both at a higher strength.

## hero-one: one finished player for 1v1 (group "Art · players", lane/hero-one, 2026-12-24)

| knob | ships | what it does |
|---|---|---|
| `art.heroOne` | 0 | 1 = the 1v1 player is one finished character: clothes modelled in, on the same 22 joints and the same moves. 0 = as before: none of it loads. **2** (lane/hero-closet) = the same, only for a player whose whole look shows on it, wearing that look, in every place checked with it (today: 1v1, the profile, the Closet, the Creator and the workouts); everybody else keeps today's player. **3** = the same, and also in the places still being checked (the other hoops modes, the hub, the Coast, the motion lessons) |

Owner, 2026-12-24: "Yes" to building ONE player first, with nothing live changed until he approves it. It reaches the player's own body in
1v1 only: not the rival, not the rewind copy, no other mode. It is read when the body spawns, so it needs a new match, or `?art.heroOne=1`
on a page load. While it is on the Closet does not dress the player; what the player owns is untouched and is back at 0.
If the file cannot be loaded, the player gets today's body.

**At 2** the body wears the player's skin tone, eyes, hair, kit colours, number and name. A guest or an account that never changed anything gets
it as made. Anyone with something it cannot show (a bought or earned garment, Creator work, a woman's body, another height or build) plays
as today, and the console says why (`[FEL-HERO]`). The full list is `docs/HERO-CLOSET.md`.

Built by `scripts/avatar/hero-one/build.py` with no hand steps; sources and licences are in `public/models/players/hero-one/CREDITS.md`.

## Finished players: the woman, and soft skin edges (lane/cast-one, 2026-12-25)

| Knob | Default | What it does |
|---|---|---|
| `art.castOne` | 0 | 1 = the 1v1 player is the finished woman, a preview. 0 = as before: none of it loads |
| `art.skinEdge` | 1 | Finished players only: soft, warmer light where skin turns out of the light. 0 = a hard edge |

Both do nothing while `art.heroOne` and `art.castOne` are 0. Read when the body spawns: start a new match, or open the page with `?art.castOne=1`.
How these characters are made and scored: `docs/CAST-ONE.md`. How to make another: `docs/MAKE-A-CHARACTER.md`.

## motion-bar: how the players move (group "Anim · hoops", lane/motion-bar, 2026-12-24)

| knob | ships | what it does |
|---|---|---|
| `anim.captureMovesOn` | 0 | Your own captured moves instead of today's clip of the same move: 0 = none, 1 = the ones you passed, 2 = the ones on trial too (the dunk's last step, slam and landing, and the 360). Read when a game starts |
| `anim.polishCarryOn` | 0 | 1 = a bone that would jump in one frame goes on at the speed it had and gives the jump back over about a sixth of a second, in place of being held to a set pace; the arm that catches the ball comes back smoothly with the ball in its hand. The clips keep their own clock, so no press is answered later |
| `anim.cleanClipsOn` | 0 | 1 = the clips cleaned in Blender play instead of today's, under the same names and lengths (some moves have two to four versions that take turns, and in 3v3 the man who passes throws it): feet on the floor instead of through it, no one-frame jumps, elbows that do not fold through the arm, the spine and shoulder blades sharing a turn. Read when a body spawns. Every mode except the Physics Arena |

No speed, distance, timing window or hitbox changes with any of them. What was measured: `docs/MOTION-BAR.md`. Adding a move: `docs/CAPTURE-A-MOVE.md`.

## muscle-view: the library's Muscles tab, moving (group "Art · players", lane/muscle-view, 2026-12-24)

| Knob | Ships | What it does |
|---|---|---|
| `art.muscleLayer` | 0 | 1 = the Muscles tab plays the exercise, the skin fades to the muscles, and they light with the rep; slow motion, pause, front and back. 0 = as before: a coloured body standing still, and nothing of the layer loads |

It is read when an exercise opens (or `?art.muscleLayer=1` on a page load). Bodies with a muscle layer: the kit man, the kit woman and the
finished 1v1 player. Any other body (the 3D scan) keeps the coloured view. Three exercises have checked timing: a squat, a hinge, a push-up;
on every other loop the muscles are lit evenly. `docs/MUSCLE-VIEW.md` has the rest.

## motion-dunks: one whole dunk (group "Anim · hoops", lane/motion-dunks, 2026-12-25)

| Knob | Ships | What it does |
|---|---|---|
| `anim.wholeDunkOn` | **1** (0 until 2026-12-26: the owner saw it on film with the other dunks left alone, and said yes) | 1 = the contest's between-the-legs is one take, from its call to the end of the landing: the body and its way through the air together, at life speed, with the world (player, ball, net, crowd) slowed in the air. Every other dunk is the game's own, untouched, from the run to the floor. 0 = the moves laid on the game's own jump |

It no longer needs `anim.captureMovesOn`, which stays 0: only this one take is built for the contest, no other captured move comes on with it. A change takes a new game. The slam window keeps its length in real seconds (0.30 s; 0.42 s on a first jump, as before). Lobs,
passes and props keep the jump they had, and so does any other dunk: nothing starts before the between-the-legs is called.

| Called (down + B) | What he does |
|---|---|
| in the last strides, off two feet (NEW: on the rest of the run that press is still the kick-up) | the take's own strides and take-off too; he runs on at 5.2 m/s instead of braking into today's plant |
| in the air, before the rise (0.3 s) | today's run and take-off; over to the take 0.12 s into the jump, where the two jumps are 2 cm apart in height |
| on the rise, up to 0.5 s | today's jump till the call; his height then comes in on the take's rise where it is as high, so he rises to the ring and does not hover |
| later | today's trick |

A second trick on top of it takes him back to the game's own jump over 0.35 s.

**FLAG, a press that changes with the switch:** down + B in about the last 0.3 s of the run was the kick-up; it is this dunk there. The line on the run ("B+DOWN on the last
steps BETWEEN THE LEGS"), a standing tip and a row on the controls sheet say so, each only while the switch is on (the sheet reads the shipped value).

**Numbers this switch sets, from what to what** (only while the take plays; with the switch at 0 every one of them is as it was):

| What | From | To | Why |
|---|---|---|---|
| Flight camera, distance from the ring | 3.47 m | 4.67 m (upright phone 6.07 m) | his feet and half the pass under the leg were below the picture |
| Flight camera, aim over the floor point under him | 1.5 m | 0.5 m (upright phone: 2.2 to 0.6 m) | the same; the camera keeps its side and, sideways, its height of 1.15 m (upright phone 1.5 m) |
| Flight camera, how long it holds | to the press | to the feet on the floor (through a hang) | the cut at the press moved the picture in the middle of the slam |
| The ball off the floor after the slam | up to 5 m, through the net again | 1.0 m at most, then as any ball, rolling away from him at 0.9 m/s | it came back through the ring |
| The roar after the landing | from its start (he stood up, then sank again) | from 0.45 s in | one rise out of the crouch, no second dip |

A **one-foot** run-up keeps today's dunk: this take leaves the floor off two feet. A **missed** slam finishes the take without the ball. A **held** slam
hangs with the hand on the front iron and a long arm, then comes down on the take's own landing. The **replay** shows the take as it was drawn.

**Two fixes to it (2026-12-25).** After the pass under the leg the free hand came back straight through the hanging thigh; it goes across the front
of the thigh and out past it now, as in the video (14 frames of one arm; `dunk_between_legs` and `dunk_360_eastbay` share them). The hang held a hidden ring
of 0.45 m; it holds the iron that is seen, with the arm at its full length and the body straight under that hand (`SCAN_RING_M`; lane/rig-bar measures the same iron in `seenIron.ts` and the two become one
number when both have landed).

**The ring is one number now, on** (owner, 2026-12-25: match the rim you see). It is `SCAN_IRON.r` in `anim/seenIron.ts`: 0.323 m, the middle of the iron on the
screen, whose bar runs from 0.302 to 0.344 m out from the centre. Two earlier readings were smaller, 0.296 and 0.31, because the net's collar, which starts
right inside the bar, was counted in.

| Number | From | To | What it moves |
|---|---|---|---|
| the slam's glow, ring (TUNED) | 0.45 m | 0.323 m, and 1.2 cm lower, the middle of the bar | the glow, in every mode with a made basket (the same scanned hoop) |
| the slam's glow, net, top / bottom | 0.82 / 0.44 m across | 0.589 / 0.316 m | the same share of the ring as before |
| the net's light and the ring of fire (`hoops/RimFx.ts` `RIM_R`, TUNED) | 0.45 m; the light 0.84 / 0.40 m across | 0.323 m; 0.603 / 0.287 m | Dunk Contest, Dunk Duel, 3-Point: the light stood 9 cm outside the iron |
| the glow's dip on a slam / in a hang | 3.5 / 5 cm | 1.1 cm at most | the scan does not bend, so more than that drew a second ring under the iron |
| the iron a lob can clank off (TUNED) | 0.45 m | 0.323 m | the Dunk Contest |
| the hand in a hang | 0.296 m | 0.323 m | the Dunk Contest |

The shot's ring (0.2286 m), the dunk's contact test (0.225 m) and the built hoop (`DUNK_RIM_RADIUS` 0.45 m, hidden under the scan, seen in the city) are not touched.

**A drawing fault fixed, on in every mode with a made basket:** the post and the board flashed white with the ring, and again when a hang let go. The scanned hoop is
one piece with one material, and the flash lit that material. Only the glow's ring and net flash now, once, on the make; the hoop's material is left alone.

Read in the running game, from the hoop's own points in the world (`scripts/probes/motion-bar/iron-ext.mjs`): the bar runs from 0.301 to 0.344 m, the same in the
Dunk Contest and in 1v1. The same eight throws of each kind (`lobs-ext.mjs`, the same dice), the lob's iron at 0.45 m and at 0.323 m:

| | 0.45 m | 0.323 m |
|---|---|---|
| Lobs off the iron | 7 of 35 | 7 of 35 |
| Caught / lost | 29 / 6 | 28 / 7 |
| Slams made, of 40 jumps | 33 | 33 |

The seven are all off-glass lobs thrown on the run, seven of the eight, before and after: that lob rises into the front of the iron. See the off-glass lob below.

**A basket, then five seconds of play, no error:** Dunk Contest (`scripts/probes/release/basket.mts`) and Dunk Duel (`scripts/probes/motion-bar/duel-ext.mjs`) pass; 3-Point
made its basket and played 3.9 of the five seconds when its time ran out.

**Why it went back to 0** (2026-12-25): off two feet every jump started in this take, and a trick other than the between-the-legs, or none, came out of it too low. The ball's
middle over the rim as it crossed the iron (0.127 m clears it), switch off / on, one run each: 360 +0.200 / -0.445, tomahawk +0.159 / -0.287, windmill +0.370 / +0.099, plain slam +0.414 / +0.115.
So he stays in the game's own jump now until the dunk is called. The owner saw it like that and said yes (2026-12-26): it is on.

**The two checks it waited for** (2026-12-26, switch off and on, the code it ships in; the ball's middle to the bar in metres, its radius is 0.12):

| | Off | On |
|---|---|---|
| Between-the-legs, off two feet: early in the air / on the beat / late | 0.143 / 0.129 / **0.112, brushes the bar** | 0.149 / 0.150 / 0.150 |
| ...called on the last steps | the kick-up | 0.152 |
| ...with a second trick on top; laid on a 360 | 0.179; 0.145 | 0.151; 0.145 |
| ...off one foot | 0.153 | 0.153 (today's dunk: the take is two-footed) |
| The 19 other dunks and the plain slam after a lob, off two feet, and 20 off one foot | today's | the same to the millimetre, but the 720 on the beat (0.163, now 0.208) |
| Phone picture, the flights only: usual frame, two runs | 6.5 / 6.7 ms | 6.6 / 6.6 ms |
| ...the slowest 5 % of frames | 9.1 / 10.7 ms | 9.7 / 10.5 ms |
| ...memory in use after a clean-up | 298 / 294 MB | 294 / 294 MB |

The first seed (7) said the same. Dunks that brush the bar today (eastbay, 720, 360 windmill, behind the back, a plain slam after a lob) still do, off and on: `dunk.ironGuardOn` in its own PR.

**The hand** (2026-12-25, caught by the coordinator on the first film of this switch): the take is built after the contest has made its dunk clips right-handed, so it was
played left-handed: the empty arm went up and the ball went through the side of the net, 0.22 m under the rim. It is made right-handed as it is built now, and the console warns when the slam
hand is more than 0.8 m off the ring. The ball crosses the iron 0.15 to 0.17 m over the rim (0.127 clears it), comes no nearer the bar than 0.147 m from its middle (its radius is 0.12) and does not leave the hand before the make:
`scripts/probes/motion-bar/ballpath.py`, which fails on the wrong film.

**On against off** (the same presses, a contest round with judges, one round each): the slam window (0.30 s, 0.34 s on the second jump), its centre, the marks line
("0/1 on the beat", 78 and 79 %) and the rival's choice are the same. On a phone (390 x 844, the mobile level, two runs each) a frame of the dunk takes 7.0 and 7.4 ms with
it on, 6.3 and 7.5 ms with it off; the slowest twentieth 9.5 and 10.2 against 8.8 and 9.8. About six more objects are in the picture, because the camera stands further back. (These runs were made before the hand was put right.)

**One drawing fault fixed for every contest hang, on in today's game:** hanging on the rim longer than 1.6 s in all brought his floor shadow back at full strength
under his feet in the air, and it came down with him. It stays on the floor now (`visual/contactShadow.ts` `OFF_FLOOR`, set by the contest). Nothing else reads it.

### Feet and arms, as a match draws them (group "Anim · polish", lane/motion-dunks, 2026-12-25)

| Knob | Ships | What it does |
|---|---|---|
| `anim.polishLand` | 0 | 1 = a foot that comes down while the body moves slows over the last 3.5 cm (3.8 m/s to nothing at 0.6 cm) and stands where it touches; what it is short of the clip it makes up the next time it lifts. 0 = it slides in at the clip's own speed. Needs `anim.polishFootLock` |
| `anim.polishKnee` | 0 | 1 = when a layer moves a foot, the knee keeps the side it has in the clip; a planted or held foot is held only as far as the leg reaches; what is left of a swinging knee is eased, the foot staying where it is. 0 = the knee side is worked out from the middle of the leg, and can turn over in one frame. Needs `anim.polishCarryOn` for the easing |

**The trade, read in live games** (night field, PRO, the same presses; planted feet = the fastest tenth, cm a frame, bar 3.0; one run each, so small
differences in pops are inside the noise):

| | Today | The three motion switches on (clean clips, captures at 2, the carry) | …and `anim.polishLand` |
|---|---|---|---|
| Planted feet, 1v1 (you / rival) | 2.5 / 2.2 | 2.4 / 2.0 | **1.6 / 1.9** |
| Planted feet, 3v3 (six bodies) | 2.2 to 6.9 | 2.2 to 6.0 | **2.0 to 2.2** |
| Joint pops a minute, you in 1v1 | 204 | 106 | 116 |
| Joint pops a minute, you in 3v3 | 188 | 121 | 89 |

On the build before the name fault was fixed the same pair read 62 and 109 for you in 1v1. The gain in the feet is large; the price is that some small pops come back, still
about half of today's.

**The hard pops were knees, not joins** (2026-12-25). Fifteen a minute for you in 1v1 with everything above on. Read frame by frame, layer by layer
(`scripts/probes/motion-bar/layers-ext.mjs`), the three moments that made nearly all of them:

| Moment | What happened | Cure behind `anim.polishKnee` |
|---|---|---|
| Closing out, and out of a jump shot | the standing-foot layer and the foot lock took the knee's side from the middle of hip and foot; with the foot held past the knee that turns over (28 to 99 degrees and back in two frames) | the side is the clip's own knee, turned with the leg |
| Closeout into the dribbling jog, at a turnover | a planted foot was held while the body ran a metre past it: the leg dragged out straight, then let go at once | a plant holds as far as the leg reaches (97 % of its length) |
| In-and-out into the spin layup | the plant had the knee 144 degrees off the clip's, given back in one frame | the plant uses the clip's own knee |

**Read in live games** (night field, PRO, one minute, hard pops = a bone turning 3,000 degrees a second or more in one frame; bar 2 a minute):

| Mode | Off | On | How it was compared |
|---|---|---|---|
| 1v1, you | 15 | **1** | live, the same game both times; feet 1.6 and 1.7 cm a frame, all pops 116 and 112 |
| 3v3, the other five together | 17 | **1** | one live minute drawn again with the switch off and on |
| 3v3, you | 7 | 9 | the same minute. **Over the bar, not cured** |

What is left for you in 3v3 is not in the foot layers: the leg already jumps in the pose under them, about 0.3 s into a crossover, a hesitation, an in-and-out and a
behind-the-back, and an arm does in the scoop layup. That is the next thing to trace.

**A name fault, fixed in two places (both behind switches that ship off).** On a player spawned for a match every node's name carries a suffix (`LeftFoot_c86`).
A rule that looks for the END of a name never finds one there.

| Where | What it did in a match | What changes, and behind which switch |
|---|---|---|
| `animPolish.ts`, the carry's legs | no leg was known as a leg, so each was carried on its own and planted feet slid | a leg is carried only when the body changes clip with it · `anim.polishCarryOn` |
| `captureClip.ts`, a captured upper body over today's legs | the one-foot take-off (`dunk_take_off_one`) kept today's arms | the captured arm swing plays, today's legs and length stay · `anim.captureMovesOn` 2 |
| `core/OccluderFade.ts` `AIM_RE` | head, chest and hips were never found, so what stands between them and the camera was judged at 1.6, 1.1 and 0.9 m over the floor point instead | **fixed, on in today's game** (coordinator, 2026-12-25): the three points follow the body. The dunk, 1v1 and 3v3 do not run this fade at all (`OCCLUDER_FADE_OFF`), so nothing changes there. Counts: 1v1 0 before and 0 after (the fade does not run there: a box put in front of him was not faded either); the three-point shootout, where it does run, 1 fade of 35 frames in 1,800 before and the same after, so nothing flickers |

`lib/babylon/anim/matchNames.test.ts` spawns a body as a match does and runs every such rule on it; it refuses a new one in the animation code.

## rig-bar: the finished players' skeleton (group "Art · players", lane/rig-bar, 2026-12-25)

| knob | ships | what it does |
|---|---|---|
| `anim.rigExtras` | 0 | 1 = the finished man and woman get finger bones and small helper bones: the palm turns to the ball, the fingers close until they touch it or the rim, and turned forearms, bent elbows and knees and raised shoulders keep their thickness. 0 = the same file and bones as before |

It does nothing unless `art.heroOne` or `art.castOne` is on. Every move keeps its pose on the 22 main bones. **One number moves with it at 1:** the held ball
sits up to 6 cm further out, in the palm, where before it was inside the edge of the hand; a shot leaves from there. Takes a new match, or
`?anim.rigExtras=1` on a page load. Measurements and pictures: `docs/RIG-BAR.md`.

## swap-in (2026-12-25): the finished players

| knob | was | ships | what changes |
|---|---|---|---|
| `art.heroOne` | 0 | 0 (2 with the lane's last commit) | at 2 the player stands in the finished body, in their own skin, hair, face, colours, number and name, in 1v1, 3v3, 3-Point, the Dunk Contest, Dunk Duel, the profile, the Closet, the Creator and the workouts. A player who chose a woman's body gets the finished woman |
| `art.heroMaps` | (new) | **1** | on a computer, the finished player's hair, shine and bare-skin pictures go up at half size; the face, the jersey and the relief stay whole. 0 = every picture whole. It does nothing on a phone, and nothing while `art.heroOne` is 0 |

At 0 every old body stands. At 2 a player whose look the finished body cannot show in full keeps the body they had. The owner's account keeps its
scan. The Physics Arena is untouched. `docs/HERO-CLOSET.md` has the table of looks, places and numbers.

## builder-bar: the new character builder (group "Art · players", lane/builder-bar, 2026-12-25)

| Knob | Ships | What it does |
|---|---|---|
| `art.builderBar` | 0 | 1 = the Closet opens as the new builder: starting faces and a mix, skin with its undertone and marks, tattoos that sit in the skin, the light and the camera on the face, tabs first on a phone. 0 = the Closet as it was |

It is read when the Closet opens (or `?art.builderBar=1` on a page load). It changes only what the editor offers: a look made with it is drawn the same in every mode
with the knob on or off, so turning it off takes nothing from anyone. `docs/BUILDER-BAR.md` has the score of the old builder, picture by picture, and what is new.

## motion-dunks: the off-glass lob on the run goes over the iron (group "Dunk · lobs", lane/motion-dunks-glass, 2026-12-25)

| Knob | Ships | What it does |
|---|---|---|
| `dunk.glassClearOn` | **1** (a plain fix, 2026-12-25) | 1 = an off-glass lob thrown on the run is met on the first beat whose flight goes over the front of the iron, 0.62 to 0.80 s into the jump. 0 = always at 0.62 s, as before |

**Why it clanked.** The throw leaves in the last metre of the run. At the launch it was aimed again to be caught 0.59 s later, and a flight that short meets the board at about 3.1 m:
its way there is up through the front of the ring. The same throw caught 0.04 to 0.18 s later meets the board at 3.4 to 3.5 m and passes over it.

**The same eight throws, called 7 to 3.4 m from the ring** (`scripts/probes/motion-bar/lobs-ext.mjs`, three seeds, each off and on): clanked 7 -> 1, caught and made 1 -> 7, the same on every seed. Every other lob is as it was, off and on: the bounce, the kick-up, the
one off the billboard, the cartwheel's, off the glass asked for standing, the passer's lob and the passer's off the glass (25 of 25 caught or dribbled in, and made). The rival throws no lobs. The one that is
left was called 3.4 m out, a stride before the line: no beat up to 0.80 s saves it. A throw that clears the iron today keeps its beat.

**What it changes for the player:** the catch comes up to 0.18 s later on the throws that used to be lost, so there is that much less time from the catch to the slam. The slam
window, the button and the score are the same.

## motion-dunks: both hands on the ball in the two-hand slam (group "Dunk · finishes", lane/motion-dunks-twohand, 2026-12-25)

| Knob | Ships | What it does |
|---|---|---|
| `dunk.twoHandUpOn` | **1** (a plain fix; 0 = as it was) | 1 = with the stick up, the free hand stays beside the ball from 0.5 s into the jump until it is through the iron |

**Measured** (five slams each way, seeds 8 to 12, one of them held and one off one foot; the first one read, `scripts/probes/motion-bar/film-ext.mjs`, the wrist to the ball's middle, frames before the iron): both hands had the ball till frame -12; then the free one
went off it, so the TWO-HAND POWER was a one-hand slam. Off: 0.43 m at -9, 0.55 at -6, 0.49 at the iron. On: 0.16, 0.17, 0.13.
All five: off 0.48 at the iron (0.68 off one foot), on 0.14 or less, from -9 on. The ball is at the iron 67 ms after the press both ways, the execution is the same, and the free hand's
top speed goes from 19.5 to 17.4 m/s. The plain slam, the REVERSE and the tomahawk are the same frame for frame.
Only the free arm moves. The finish is still decided by the stick at the press, the ball, the window, the contact and the score are as they were. Called tricks, the REVERSE, lobs in the air,
props and the rival are left alone. New numbers: 0.5 s, 0.14 s to ease, 0.17 m.

## rig-bar: a body in the air is drawn where the move puts it (group "Hoops · contact", lane/rig-bar-air, 2026-12-25)

| knob | ships | what it does |
|---|---|---|
| `hoops.heldHeight` | 0 | 1 = in the 1v1 a dunk, a rim hang, a finish and a jump shot alone set how high the body is. 0 = gravity pulls on it as well, as before |

**The fault, in today's game.** Those moves write the body's height every frame, but its physics capsule went on gathering fall speed, so the body is drawn under
the height that was set: in the 1v1 itself 3.5 cm at the slam and 7.8 cm just before landing on a plain dunk, 12 to 13 cm by the end of a rim hang. After landing it
is off the floor by 1 to 2 cm for about a quarter of a second (15 cm in the physics test
without the game round it). At 1 both are 0, in the game and in that test (`scripts/contact-system-tests.ts`, part D). The way across the floor, bumps in the air,
and a defender's own jump are not touched. The 3v3 has no such capsule, so nothing changes there.

## rig-bar-whistle: the whistle stops the play (group "Hoops · rules", lane/rig-bar-whistle, 2026-12-25)

| knob | ships | what it does |
|---|---|---|
| `hoops.whistleStopsPlay` | 1 | 1 = from a whistle to its hand-over no shot and no dunk starts; a body in the air lands first; a basket by the team that was called does not count. 0 = as before |

**The fault it fixes.** A charge, three seconds, a hand check or a reach is carried out 0.6 to 0.9 s after the whistle, so the call can be read. Nothing else stopped
in that time: the ball handler could still jump, and the ball left his hands while he hung on the rim. One rule for the 1v1 and the 3v3 and for both teams
(`lib/babylon/hoops/whistle.ts`). The team that was fouled keeps a shot it already had in the air. A play without a whistle is not touched.

## motion-dunks: a slam that goes down through the ring counts, on any phone (group "Dunk · finishes", lane/motion-dunks-contact, 2026-12-25)

| Knob | Ships | What it does |
|---|---|---|
| `dunk.sweptContactOn` | **1** (a plain fix, 2026-12-25) | 1 = the ball's way between two pictures is looked at as well, every centimetre, by the same rule a picture is judged by. 0 = only where the ball is on each picture, as before |

**Why a clean slam was called SHORT OF THE IRON.** The contact is asked for on each picture, in a band 10 cm high at the ring. A slam falls faster than that between two pictures, the more so
when a picture lasts longer, so the ball was over the band on one and under it on the next, went down through the net in his hand, and half a second later the dunk was a miss.

Slams judged CLEAN at the press and then called short (`scripts/probes/motion-bar/film-ext.mjs`, `PROBE_FPS`; the contest with `MB_CONTEST=1`):

| | Pictures a second | Before | Now |
|---|---|---|---|
| Practice runway, ten dunks on two seeds, one with the fingered hands | 60 | 0 of 20 | 0 of 20 |
| | 30 | 5 of 20 | 0 of 20 |
| | 20 | 6 of 20 | 0 of 20 |
| The contest itself, three each way, the player | 30 | 6 of 15 | 0 of 12 |
| | 20 | 7 of 14 | 0 of 12 |
| The same contests, the rival | 30 | 0 of 5 | 0 of 12 |
| | 20 | 0 of 3 | 1 of 11 |

On the practice runway the windmill was lost every time at 30 and at 20, in the contest the two-hand slam. At 60 it is rare, not impossible: one two-hand slam was lost there in an earlier film, with the
fingered hands on. The rival's one is a real miss: his ball came down 0.4 m from the middle, outside the iron. His slams are judged by the same line. Thirty presses too early or too late, ten at each speed, are all misses.

The way is asked every centimetre with the rule a picture is judged by, from half across the lip inward, where a picture lets the ball go too. A ball that only grazes the outside of the iron is no make.

**What does not change:** the radius a ball in the ring is judged by, the band, the press window, its judging, the score, the 0.6 s after which a slam is short. Only a press already judged good can come to
the iron at all, so a bad press stays a miss. 1v1 and 3v3 do not have the fault: there the ring decides a dunk when he takes off, whatever the pictures do.

## rig-bar-dead: a basket ends the play, and the body's height in the air goes on (group "Hoops · rules" and "Hoops · contact", lane/rig-bar-dead, 2026-12-26)

| knob | ships | what it does |
|---|---|---|
| `hoops.noCallAfterBasket` | 1 | 1 = from a counted basket to the check-up nothing is called, on either player or team, in the 1v1 and the 3v3. 0 = as before |
| `hoops.heldHeight` | 1 (was 0) | as described above; it now ships on |

**The fault it fixes.** After a basket the ball stays the scorer's for 0.7 to 1.6 s, until the check-up, and the referee went on calling. Measured with
`hoops.whistleStopsPlay` at 0 and at 1, so it is older than that rule: in the 3v3, waiting under the ring and then laying it in, one of five baskets was followed by a
three-seconds call 15 frames later. At `hoops.noCallAfterBasket` 1: none of five, the score is the same, and the ball goes where the check-up sends it. In the 1v1 no such call was seen
in play (its three-second count starts again at the release); the rule covers it as well, because the code could reach a charge, a reach or a hand check there.
Covered: three seconds, out of bounds, charges, reaches, hand checks and body fouls. Not covered: a clean steal, which is not a call. A call after the check-up stands.

## rig-bar-hang: the rim hang of the finished players (group "Art · players", lane/rig-bar-hang, 2026-12-26)

No new knob: it is part of `anim.rigExtras` (still 0), and only a body with finger bones has it. At 1 a dunker who earns a hang stops in front of the ring, takes it with both hands, keeps
facing it and comes down where he hung. **Numbers it brings with it at 1** (`RIM_GRIP` in `lib/babylon/anim/rimReach.ts`, by eye): the head stays 0.42 m in front of the ring's middle on
every such dunk, hang or not, so he also lands up to about half a metre further out than before; the way down after a hang runs at 0.7 of its pace (0.21 s becomes 0.30 s).
What happens to the shot, the score and the time of the slam is the same. At 0: everything as before, also his half turn under the ring, which is an old fault of every body.

## rig-bar-turn: a dunker does not spin under the ring (group "Hoops · big plays", lane/rig-bar-turn, 2026-12-26)

| knob | ships | what it does |
|---|---|---|
| `hoops.dunkNoTurn` | 0 | 1 = in the 1v1 and the 3v3 a dunker looks along the line he jumped on until he lands. 0 = as before: he turns to the ring from where he is, and because his body passes under it he spins half round (17 of 24 recorded hangs) |

Every body, both sides. Where he flies, the ball and the odds do not change. The dunk contests have their own flight code and are not touched.

## hoops-step-route, 2026-12-25: the defender's loop follows his travel (group "Hoops · transitions")

| knob | ships | what it does |
|---|---|---|
| `hoops.stepRouteOn` | **0 (ships off)** | 1 = a moving AI defender (mates and rivals, 1v1 and 3v3) plays the loop whose feet go the way he travels against his chest. 2 = your own defender too. 0 = as before: the loop is chosen from the man, else the lateral slide. |
| `hoops.steppingDefenceOn` | 0 (unchanged) | Also finds the new turn-and-run pair `bball_def_retreat_run_left/_right` (it replaces the reversed capture in the 100–160° band at 3.2 m/s and over). |

**What the route does** (`anim/basketballTree.ts` `routeDefence`, pure; the modes pass the AI's `travelOffRad` only while the knob is on):

- within 38° of his chest: the run (from 1.2 m/s; out at 0.9), or the closeout step while he closes out;
- past 128° (114° where the body plays the turn-and-run pair, at its speed): the backpedal, which the stepping knob turns into the pair;
- between: the slide on the side he TRAVELS; the crossover step when the mode's flag says so or his whole speed is past
  `DEF_RUN_ENTER_MPS` (2.6, out at `DEF_RUN_EXIT_MPS` 2.1: both reused, neither changed);
- 6° of hysteresis on each line, and a box-out that travels faster than 1.2 m/s runs instead of standing.

**New numbers** (all behind the knobs): `ROUTE_FWD_DEG` 38, `ROUTE_BACK_DEG` 128, `ROUTE_RETREAT_DEG` 114, `ROUTE_HYST_DEG` 6,
`ROUTE_RUN_ENTER_MPS` 1.2, `ROUTE_RUN_EXIT_MPS` 0.9. The turn-and-run clip (`anim/authored/basketball.ts` `buildDefRetreatRun`):
stride 4.0 m/s, 135° off the chest, loop 0.27 s, foot lift 0.08 m, hips −48°, spine 34°, neck 12°. The lines come from the bench
(`scripts/probes/hoops-gap/slide-bench.mts --state … --dirs aN`, `NOSTEER=1 TOP=3.6`: an AI body, each loop forced at each angle).

**The legs layer** (`stepLegs()`): confirmed and fixed. Under a held defensive beat (hand up, steal reach) with the stepping knob on,
the legs played the OLD captured slide while the tree played the `_v2` slide. Bench, hand up over a lateral slide at 1.5 / 2 / 2.5 m/s,
planted-foot p90 cm a frame: 4.2 / 6.2 / 1.0 before the fix, 1.0 / 0.0 / 0.0 after. It changes nothing while the stepping knob is 0.

**Measured in play** (the rig, `scripts/probes/hoops-gap/def-feet-ext.mjs` + `def-feet-read.mjs`; 1 min of bot play a run, 1v1 seeds
7 11 23 31 47, 3v3 seeds 7 11 23; EVERY defending frame moving at 0.5 m/s or more, whatever clip plays; planted lower foot, cm a frame,
p50 / p90):

| | both 0 | stepping 1 | route 1 | stepping 1 + route 1 | stepping 1 + route 2 |
|---|---|---|---|---|---|
| 1v1 AI defender | 2.08 / 9.52 | 1.74 / 9.18 | 2.11 / 9.92 | **1.14 / 7.91** | 1.25 / 8.42 |
| 1v1 you (bot) | 0.30 / 5.72 | 0.49 / 5.89 | 0.54 / 6.71 | 0.61 / 5.53 | 0.96 / 7.82 |
| 3v3 AI defenders | 2.12 / 10.15 | 2.23 / 10.48 | 1.97 / 10.45 | 1.99 / 10.18 | 1.60 / 9.40 |
| 3v3 you (bot) | 1.34 / 10.25 | 0.69 / 7.79 | 1.74 / 9.72 | 0.79 / 8.93 | 0.54 / 7.50 |

(The "route 2" column was run before the last two changes to the route, so read it as a guide only.)

**Both ship 0.** The 1v1 AI defender is better in every seed but one at p50 (five seeds: 2.09 → 1.22, 1.87 → 1.17, 1.94 → 0.54,
2.01 → 1.76, 2.88 → 0.80). The 3v3 AI defenders are not better (three seeds: 1.98 → 2.49, 1.93 → 1.97, 3.40 → 1.86), and your own
1v1 defender's p50 is worse with the stepping slide on. Each run plays a different game after the first possession, so differences
under about 0.4 cm at p50 are noise. Nobody has looked at it: the meter reads feet, not how the run or the turn-and-run looks.

**Controls.** The recorder's clip-name subset gives the old meter's number exactly (1v1 seed 7: 140 frames, 1.97 / 9.43, the same as
`scripts/probes/hoops-anim/anim-ext.mjs`). With both knobs 0 the final build replays the pre-change build bit for bit (1v1 seed 7,
3 600 frames of every body's root and feet), and the bench's 56 knobs-off rows are identical.

**What still skates with both on** (AI, most frames first): the run and the closeout step when the travel is 20–40° off the chest at
2.8 m/s and over (p50 2.4–4.5), the stance and idle loops in the 13 frames before a loop may change, the crossover step going forward
of 60°, and every loop past about 1.5× its stride. The reversed capture backpedal still reads 1–5 cm between 160° and 180°.

### 1v1-only defence feet (owner 2026-12-25: "On in 1v1 only")

| Knob | Default | What it does |
|---|---|---|
| `hoops.defFeet1v1On` | **1** | While a 1v1 runs, the stepping-defence clips (`hoops.steppingDefenceOn`) and the travel route at level 1 (`hoops.stepRouteOn`, AI defenders) are on for that game. The two global knobs stay 0, so 3v3 and every other mode are as before. 0 = the 1v1 as before, exactly. Measured in 1v1 play (browser rig, 5 seeds, 1 min each): the rival's planted foot 2.08 / 9.52 → 1.14 / 7.91 cm a frame (p50 / p90). 3v3 measured no better (2.12 / 10.15 → 1.99 / 10.18), so it is left out. Not seen by eye or on a phone. |

## Courts: each court's own hour and sound (owner 2026-12-25, "each court lit by its own hour", "each court has its own sound", then "Tune both on")

Group **Courts · hour and sound**. All three are read when a game loads. Both ship ON. Nobody has seen the light or heard the sound:
every number below was set by measurement.

| Knob | Default | What it does |
|---|---|---|
| `court.ownLight` | **1** | On Blossom Park, Orbit, the Canopy Court and the Night Rooftop (1v1, 3v3, 3-Point) the sun, sky fill, grade, player rim light, sky dome and the end of a game come from `COURT_HOURS` (`lib/babylon/scene/courtHours.ts`). 0 = the golden hour on every court, as before. Venice keeps its sunset either way. Numbers on lights that already exist: nothing is added. |
| `court.ownSound` | **1** | 1v1 and 3v3 play the place under the crowd (`COURT_BEDS`, `lib/babylon/audio/court/courtBed.ts`), through the weather beds' channel into the SFX bus. 0 = the crowd bed alone, as before (nothing is built). |
| `court.ownSoundLevel` | **1** (0–1.5) | × every layer of the court's sound. |

**The before pictures.** With the golden hour everywhere the Night Rooftop was lit as a sunset: sun `#FFB36B` at 2.4, sky fill
`#FFD9A0` at 0.75, a sandy daylight deck under a night skyline, and it "went to dusk" like the others.

**The light table** (`COURT_HOURS`; every number is new):

| Court | Hour | Key | Fill | Exposure / contrast | Rim | End of a game |
|---|---|---|---|---|---|---|
| Blossom Park | spring afternoon, the pink hour | `#ffc4a8` 2.6, from [-0.6, -1, -0.35] | `#e8a0c8` 0.6 | 1.2 / 1.35 | `#ffdbe8` 1.4 | sun ×0.94 toward `#ff9a7c`, fill ×0.94 toward `#b48ac6`, mix 0.5 |
| Orbit | one hard amber sun | `#ff9444` 2.4, from [-0.75, -0.68, -0.4] | `#b4a8d4` 0.55 | 1.46 / 1.4 | `#bcd2ff` 1.5 | nothing moves |
| Canopy Court | afternoon under the leaves | `#ffdca0` 2.6, from [-0.6, -0.75, -0.4] | `#f0dc9c` 0.5 | 1.16 / 1.36 | `#f2ffd6` 1.4 | sun ×0.9 toward `#ffb36b`, fill ×0.84 toward `#e8d29a`, mix 0.6 |
| Night Rooftop | night, under the court floodlights | `#eedcff` 2.7, from [-0.5, -0.82, -0.35] | `#b4a8d4` 0.3 | 1.38 / 1.38 | `#c4a6ff` 1.8 | the night deepens: key ×0.89, fill ×0.8, colours unchanged, the court's lamps ×2.2 |

(Golden hour, for comparison: key `#ffb36b` 2.4 from [-0.6, -1, -0.35], fill `#ffd9a0` 0.75, exposure 1.12, contrast 1.12.)
Also per court: the vignette (Rooftop 1.8 navy, Orbit 0.4, the parks 1.4), the bloom (Rooftop 0.15, the others the golden 0.35: under
the Rooftop's key the ball bloomed into a pale halo), the colour curves (Orbit keeps the golden hour's) and the sky dome.

**What the tuning found.** The floor is blue paint, the ball is orange and the home shirt is teal. The painted lines want a BRIGHT
floor (they fell 5–7 % on a desktop and in 3v3 whenever key, fill or exposure came down); your own player against the backdrop and the
ball against the body behind it want it DIMMER. The golden hour sits in the middle, so each court's own hour is a narrow step from it.
**The Night Rooftop is still a floodlit lilac night, not a dark one.** Darker was tried three ways and each lost a number: a cool dim
key (ball against floor 3.13 → 2.33), a low fill (rival against backdrop −4 %, lines on a desktop −5 %), and a heavy dark vignette
around the court (fine in 1v1, lines in 3v3 3.96 → 3.67). Readability won; the night is in the colour and in how a game ends.

**Readability, measured** (`scripts/probes/court-hours/shots.mts`, `GOLDEN=1`: the real mode, seed 7, frozen 3 game seconds in; WCAG
contrast ratio; each cell is golden rig → the court's own hour ON THE SAME FROZEN FRAME, so the two differ by the light alone).
1v1:

| Court | View | Stop | you vs backdrop | rival vs backdrop | ball vs floor | court lines | ball vs what is behind it |
|---|---|---|---|---|---|---|---|
| Night Rooftop | phone sideways | start | 2.23 → 2.38 | 1.19 → 1.23 | 3.05 → 3.46 | 3.07 → 3.14 | 1.99 → 2.03 |
| Night Rooftop | phone sideways | end | 2.45 → 2.52 | 1.29 → 1.28 | 3.22 → 3.60 | 3.02 → 3.12 | 1.99 → 2.05 |
| Night Rooftop | phone upright | start | 2.44 → 2.54 | 1.12 → 1.16 | 2.90 → 3.01 | 3.02 → 3.07 | 1.83 → 1.87 |
| Night Rooftop | phone upright | end | 2.69 → 2.70 | 1.22 → 1.20 | 3.09 → 3.13 | 3.01 → 3.09 | 1.80 → 1.87 |
| Night Rooftop | desktop | start | 2.55 → 3.01 | 1.28 → 1.38 | 3.21 → 4.00 | 3.25 → 3.23 | 2.19 → 2.54 |
| Night Rooftop | desktop | end | 2.79 → 3.19 | 1.41 → 1.46 | 3.46 → 4.18 | 3.06 → 3.11 | 2.16 → 2.55 |
| Orbit | phone sideways | start | 2.24 → 2.84 | 1.06 → 1.30 | 2.77 → 3.16 | 3.07 → 3.12 | 1.82 → 1.89 |
| Orbit | phone sideways | end | 2.45 → 2.84 | 1.15 → 1.30 | 2.94 → 3.15 | 3.01 → 3.12 | 1.82 → 1.89 |
| Orbit | phone upright | start | 2.46 → 2.94 | 1.07 → 1.30 | 2.61 → 3.09 | 3.04 → 3.14 | 1.93 → 1.90 |
| Orbit | phone upright | end | 2.70 → 2.94 | 1.16 → 1.29 | 2.79 → 3.09 | 3.04 → 3.13 | 1.93 → 1.90 |
| Orbit | desktop | start | 2.42 → 3.37 | 1.18 → 1.53 | 3.28 → 4.00 | 3.32 → 3.27 | 2.29 → 2.43 |
| Orbit | desktop | end | 2.65 → 3.37 | 1.30 → 1.53 | 3.53 → 4.00 | 3.08 → 3.27 | 2.27 → 2.43 |
| Blossom Park | phone sideways | start | 2.17 → 2.37 | 1.08 → 1.12 | 3.13 → 3.33 | 2.98 → 3.06 | 2.17 → 2.23 |
| Blossom Park | phone sideways | end | 2.39 → 2.50 | 1.17 → 1.17 | 3.31 → 3.46 | 2.92 → 3.04 | 2.15 → 2.24 |
| Blossom Park | phone upright | start | 2.39 → 2.58 | 1.08 → 1.12 | 2.86 → 2.90 | 3.02 → 3.14 | 2.21 → 2.24 |
| Blossom Park | phone upright | end | 2.62 → 2.72 | 1.18 → 1.18 | 3.08 → 3.21 | 3.01 → 3.16 | 2.17 → 2.27 |
| Blossom Park | desktop | start | 2.44 → 2.75 | 1.21 → 1.27 | 3.17 → 3.50 | 3.16 → 3.23 | 2.10 → 2.21 |
| Blossom Park | desktop | end | 2.68 → 2.90 | 1.32 → 1.33 | 3.40 → 3.65 | 2.95 → 3.09 | 2.06 → 2.20 |
| Canopy Court | phone sideways | start | 2.17 → 2.57 | 1.05 → 1.11 | 2.58 → 2.86 | 2.95 → 3.14 | 1.81 → 1.87 |
| Canopy Court | phone sideways | end | 2.32 → 2.77 | 1.13 → 1.17 | 2.71 → 3.03 | 2.90 → 3.10 | 1.76 → 1.88 |
| Canopy Court | phone upright | start | 2.33 → 2.98 | 1.05 → 1.11 | 2.57 → 2.89 | 2.96 → 3.18 | 2.02 → 2.13 |
| Canopy Court | phone upright | end | 2.54 → 3.18 | 1.13 → 1.18 | 2.83 → 3.12 | 2.97 → 3.20 | 2.02 → 2.14 |
| Canopy Court | desktop | start | 2.45 → 2.90 | 1.19 → 1.29 | 3.13 → 3.63 | 3.14 → 3.31 | 2.82 → 2.88 |
| Canopy Court | desktop | end | 2.69 → 3.13 | 1.30 → 1.38 | 3.36 → 3.89 | 2.95 → 3.09 | 2.87 → 2.96 |

3v3 (phone sideways):

| Court | View | Stop | you vs backdrop | rival vs backdrop | ball vs floor | court lines | ball vs what is behind it |
|---|---|---|---|---|---|---|---|
| Night Rooftop | phone sideways | start | 3.01 → 3.05 | 1.44 → 1.49 | 5.38 → 5.82 | 3.96 → 3.89 | 3.11 → 3.27 |
| Night Rooftop | phone sideways | end | 3.09 → 3.22 | 1.48 → 1.52 | 5.17 → 5.71 | 3.52 → 3.62 | 2.96 → 3.24 |
| Orbit | phone sideways | start | 3.05 → 2.75 | 1.44 → 1.64 | 6.12 → 5.51 | 4.08 → 4.92 | 4.28 → 2.57 |
| Orbit | phone sideways | end | 3.11 → 2.75 | 1.48 → 1.64 | 5.84 → 5.51 | 3.60 → 4.92 | 4.03 → 2.57 |
| Blossom Park | phone sideways | start | 3.02 → 3.13 | 1.35 → 1.37 | 5.35 → 5.55 | 3.88 → 3.89 | 3.79 → 3.77 |
| Blossom Park | phone sideways | end | 3.10 → 3.27 | 1.39 → 1.39 | 5.14 → 5.44 | 3.42 → 3.61 | 3.59 → 3.71 |
| Canopy Court | phone sideways | start | 2.64 → 2.77 | 1.33 → 1.39 | 5.41 → 5.79 | 3.92 → 3.91 | 2.38 → 2.35 |
| Canopy Court | phone sideways | end | 2.86 → 2.98 | 1.35 → 1.39 | 5.17 → 5.60 | 3.50 → 3.48 | 2.24 → 2.30 |

Worst cells: −1.8 % (Orbit, phone upright, ball vs what is behind it; the Rooftop's lines at the start of a 3v3). Everything else
is level or up. Three limits of the measure: (1) the golden comparison is made after the end-of-game stop, so the court's lamps
are at their end-of-game strength in it; (2) the "ball" mask grows when the ball blooms, which is how the Rooftop's bloom was
found; (3) **3v3 in Orbit is not a clean comparison**: see the next paragraph. Its row compares the court's own hour with every light
×1.5 against a golden rig at ×1. Against knob-0 loads that had the same ×1.5 (separate loads): you 2.50–2.51 → 2.75, rival
1.35–1.41 → 1.64, ball vs floor 5.48–5.59 → 5.51, lines 4.93–4.95 → 4.92.

**Found on the way: the black-screen watchdog fires in Orbit 3v3, with the knob off too.** The 3v3 opening shot over Orbit is mostly
black space. `core/RenderWatchdog.ts` reads it as a black screen and runs its rescue (every light ×1.5 for the rest of the game) on
every load the probe made, knob 0 and knob 1. That is how Orbit 3v3 plays today on this rig; a real device was not checked. With the
first own-hour table for Orbit (a black sky dome and a 1.6 vignette) the shot was darker still and the watchdog ended the game with
"Display problem detected" (3 loads of 3); Orbit's sky now keeps a faint blue band and a 0.4 vignette, the shot is as bright as with
the knob off or brighter (page luma 15.0 / 17.5 / 17.5 against 14.4 / 17.3 / 17.2), and 3 loads of 3 play (6 of 6 counting the first, dimmer fix). The rescue itself was
not touched.

**Controls.** Knob 0: the build's lights and grade equal the build before this work value for value (Rooftop and Blossom, start and
end). Venice: equal with the knob 1. `CONTROL=dark` (every light ×0.15) drops the lines 3.05 → 1.81 and the mean luminance
0.134 → 0.038 with 43 % of the picture crushed, so the probe tells a bad light from a good one; the contrast ratio alone does not (a
dark body on a lit deck scores higher), so read it beside the lines. 3-Point on the Rooftop and in Orbit loads and plays with the
knob on (pictures only: the probe's measure needs a rival).

**Phone rows, Night Rooftop, both knobs 0 → 1** (`scripts/probes/_perf-sweep.mts` on the zone page, SEED 7, RASTER 4, 6 game s,
THROTTLE 4, `CHECK=1`): the counted rows are the same with the knobs off and on, and the check
passes both ways ("CHECK: 2 modes inside their budgets").

| Mode | Phone | Draws | Meshes | Vertices | Texture MB |
|---|---|---|---|---|---|
| 1v1 | upright | 85 → 85 | 44 → 44 | 152k → 152k | 152 → 152 |
| 1v1 | sideways | 97 → 97 | 53 → 53 | 178k → 178k | 152 → 152 |
| 3v3 | upright | 179 → 179 | 69 → 69 | 228k → 228k | 188 → 188 |
| 3v3 | sideways | 187 → 187 | 73 → 73 | 251k → 251k | 188 → 188 |

**The sound table** (`COURT_BEDS` and `COURT_CUE_TRIM`; **nobody has heard any of it**):

| Court | Layers (level) | Cue volume × |
|---|---|---|
| Venice | waves 1, gulls 0.3, wind 0.6 | 0.5 |
| Blossom Park | birds 0.8, wind 0.8 | 0.35 |
| Canopy Court | birds 1, wind 0.9 | 0.35 |
| Orbit | hum 0.85, wind 0.5 (the station's air: the part a phone can carry) | — |
| Night Rooftop | wind 0.8, hum 0.6 | — |

A level multiplies the weather beds' own gain for a loop (wind 0.028, hum 0.012) and, for a cue (a wave, a bird, a gull), both how
often it comes and its volume; the cue trim multiplies its volume only (`cueTrim`, a new optional input of `mountBeds`, absent = 1).

**Levels, measured** (`scripts/probes/court-hours/sound.mts`). The crowd bed is the recording; on its bus in a live 1v1, un-ducked,
its median RMS is −44.2 to −44.7 dBFS (46 ms windows) and it peaks at −19 to −22. Each layer rendered offline at its level:

| Court | Bed, whole (dBFS RMS) | under the crowd | above 300 Hz | loudest single layer while it sounds | highest peak |
|---|---|---|---|---|---|
| Venice | −54.2 | 9.8 dB | −55.3 | a wave −51.9 | −32.3 (a wave) |
| Blossom Park | −55.5 | 11.1 dB | −54.0 | wind −55.7, a bird −56.0 | −38.1 (a bird) |
| Canopy Court | −54.3 | 9.9 dB | −53.0 | a bird −52.5 | −36.1 (a bird) |
| Orbit | −54.4 | 10.0 dB | −58.2 | hum −55.9 | −44.5 |
| Night Rooftop | −54.0 | 9.6 dB | −54.2 | wind −55.7 | −41.7 |

Before the tuning a bird sounded at −43 (over the crowd) and peaked at −27, a wave peaked at −30, Blossom's bed sat at −58.8 and
Orbit had −71.9 above 300 Hz (the hum alone: nothing a phone would play). On the live 1v1, all five courts: the bed starts with the
crowd bed, the SFX bus it plays into falls 1 → 0.631 (−4.0 dB) under a voice line, the bed stops with the mode, and with a net and two
bounces played on top the two buses' peaks sum to −18.4 dBFS at most, 15 dB under the limiter's −3. That last read is thin: the
slow rig gave 55–108 windows a court, so a short peak can be missed; the bed itself adds at most −32 dBFS to any peak. With
`court.ownSound` 0 no bed is mounted.

```
ENTRY=../grade-rig/sweep-entry.mjs node scripts/probes/hoops-gap/build.mjs <site> gb     # the picture page
ENTRY=../court-hours/sound-entry.mjs node scripts/probes/hoops-gap/build.mjs <site> snd  # the sound page
node scripts/probes/hoops-gap/serve.mjs <site> 3998
GOLDEN=1 PAGE=http://127.0.0.1:3998/gb.html OUT=<dir> LOCATIONS=rooftop,orbit,blossom,canopy PROFILES=landscape,portrait,desktop TAG=after npx tsx scripts/probes/court-hours/shots.mts
GOLDEN=1 MODE=threevthree PAGE=... PROFILES=landscape TAG=after npx tsx scripts/probes/court-hours/shots.mts
FEEL='{"court.ownLight":0}' ... TAG=before npx tsx scripts/probes/court-hours/shots.mts    # the before pictures
VARIANTS=<json> ... npx tsx scripts/probes/court-hours/shots.mts                           # try lights on the frozen frame, no rebuild
BEFORE=<dir> AFTER=<dir> OUT=<dir> npx tsx scripts/probes/court-hours/sheet.mts            # before | after contact sheets
PAGE=http://127.0.0.1:3998/snd.html LOCATIONS=venice,blossom,canopy,orbit,rooftop SECONDS=32 npx tsx scripts/probes/court-hours/sound.mts
```

### 5-on-5 (five-on-five slice 1, 2026-12-25; owner: "5 on 5 basketball", online first)

| Knob | Default | What it does |
|---|---|---|
| `hoops.fiveOn` | **0** | The switch for the 5-on-5 full-court mode. Slice 1 built the foundations only (the full-court rules, five roles, ten seats, a headless ten-AI game: `docs/FIVE-ON-FIVE-PLAN.md`), so there is no mode to turn on yet and 1 changes nothing today. The next slice's mode mounts only behind it. Ten humans online also needs the game server updated and started with its own switch (`NETD_FIVE_ON=1`), which is the owner's to do. |

### 5-on-5, the AI's three (owner, decision card 2026-12-26: "about 40%")

| Knob | Default | What it does |
|---|---|---|
| `hoops.fiveThreeProPct` | **0.40** | How often an OPEN three by a PRO-level AI goes in, in 5-on-5 only. A first value for the owner to feel. The shot model 3-a-side plays with gives a PRO AI 81% on an open jumper from 7.7 m, which on the full court made AI threes go in 56% overall; that shared model is not edited. `lib/babylon/hoops/fullcourt/threes.ts` sits on top of it: an open three goes in at this number, a contested one less, by the shared model's own falloff under that contest. ROOKIE is 30% and ELITE 45% (fixed constants beside it; `assumption:` the owner said "rookie lower, elite a little higher"). Twos are untouched, and so are 1v1 and 3v3. There is no playable 5-on-5 yet, so today it moves the headless ten-AI game only. |

Measured on the headless game (five seeds, four 5-minute quarters, PRO): threes made 87 of 154 (56%) before, 45 of 148 (30%) after; points
a possession 1.11 → 0.98; field goals 55% → 53%; twos 211 of 383 → 236 of 380. `npx tsx scripts/probes/five/five-sim.mts` (add
`--sim FIVE_THREE_ON=0` for the before, which reproduces the earlier table to the byte).

### The story's monsters, sculpted (lane/monster-bar, 2026-12-26; owner: the monsters must stand beside the best in games)

| Knob | Default | What it does |
|---|---|---|
| `art.monsterOne` | **0** | 1 = the storm-born that have a finished body wear it in Chapter 2. First the Downpour: an old street court standing up, its board the face, its net falling rain, the lost ball burning in it. One mesh, one material, one draw; its own clips for waking, standing, walking, both blows, a hit, being open and being beaten, all paced by the fight's own timings. 0 = the stand-ins exactly as before, and no file is fetched. The hit shape, the timings, the damage and the steering are the same either way: nothing of it is read by the simulation. A file that fails to load or fails the creature gate leaves the stand-in. |

New numbers, looks only, flagged for the owner's eye (`lib/babylon/creatures/monsterMotion.ts`, `monsterOne.ts`): the ease between two clips 0.10 s into
a blow, 0.22 s into the open stand, 0.28 s back to standing, 0.18 s and 0.12 s into waking and the defeat; the walk is a full walk from 0.9 m/s;
the storm's wall lights softly once when it rises, when the overhead lands and when it falls (+0.42 at most, a third of it left after 0.35 s;
none with reduced motion).
It lies as a heap until the player is 30 m away (its notice range, 20 m, is untouched). Beaten, it finishes its own 2.05 s even though the next scene has begun,
then goes back into the court in 0.9 s; if it stands between the camera and the player it turns see-through in 0.15 s and starts to go down after 0.75 s.
It stands 5% larger than it was sculpted (3.27 m at rest, 3.4 m reared up; the hit shape stays 3.2 m tall and 1.1 m round). It casts a shadow on a
computer, not on a phone.

| Knob | Default | What it does |
|---|---|---|
| `story.ch2FightLight` | **0** | 1 = the storm lights its own fights, whichever body the foe wears: the storm's wall is drawn behind the fight only (between the camera and the fight it was what turned the floor black), the court is wet and catches a low cool light from behind the foe, the stand-ins get a cool edge. No lamp, no draw added. |
| `story.seeThrough` | **0** | 1 = a hoop's post between the camera and the player is drawn with fine holes, so it never hides you. The camera, the hoop and the shots are unchanged. |

New numbers (`world/ch2/fightLight.ts`, `host/seeThrough.ts`), looks only: the low light 9 m behind the foe and 5 m up; the court's cool light 0.05, its
streak 0.55, its sheen 0.20; the stand-in's edge 0.55; the see-through cone 1.7 m wide at the player, 0.3 m at the eye, one point in twelve left standing.

Added to the three above (lane/monster-bar, 2026-12-26):

| Knob | Ships | What it does |
| --- | --- | --- |
| `story.foeFacing` | **0** | 1 = the drawn body of a foe turns to whoever it is after, you or your partner. A blow turns a foe the way it was pushed, so you fought its back. The fight's own facing (guard, lock points, where a blow lands) is unchanged. |

`host/foeFacing.ts`, looks only: turns at 4.5 rad/s at most, held through a strike. Changed since the lines above: the court's streak 0.55 to 0.30 (it
read as pink beside the red danger mark), and half the court's light once no foe is up. A beaten sculpted body that would stand before the player drops
flat in 0.26 s and is under the court 0.16 s later, in place of the see-through it had. On a computer the see-through things of the fight stay out of
the depth the corner-darkening reads (`story.ch2FightLight`).

Changed again, looks only (lane/monster-bar, 2026-12-26):
- `story.seeThrough`: the hoop that stands between the camera and the player now fades out whole in 0.16 s and comes back the same way (it had
  fine holes in a cone, whose edge read as grain on the arriving board). It goes when the line from the eye to the player passes within 0.9 m of it and
  comes back past 1.25 m (`host/seeThrough.ts` SEE).
- `art.monsterOne`, the Downpour: thrown up, it hangs in a clip of its own (1.5 s) and lands in another (0.8 s, squash and dust); before, it held its
  stunned pose in the air. It is drawn at least 1.8 m from the player (its fight place is unchanged). Beaten, it comes apart into 20 pieces that
  part 2.4 m/s to either side of the camera's line, and the court takes them from 0.36 s on; before, it dropped flat (`creatures/crumble.ts` CRUMBLE).
  A small one in the player's way goes under in 0.34 s.
- `art.monsterOne` on phones: up to three of a kind are drawn as one skinned mesh (`creatures/monsterPack.ts`).
- The sculpted bodies stay out of a computer's corner-darkening; a soft dark disc under each (3.6 m / 0.75 under the Downpour) keeps it on the floor.

## rig-bar-drop: two ways down from the rim (group "Art · players", lane/rig-bar-drop, 2026-12-26)

| knob | ships | what it does |
|---|---|---|
| `anim.hangTurn` | 0 | Needs `anim.rigExtras` 1. 1 = he lets go of the rim with one hand first and turns to land facing the court. 0 = he faces the board until he lands |
| `hoops.madeBallClear` | 0 | Turn it on together with `anim.rigExtras`. 1 = after such a dunk the ball drifts out of the net to the other side of the ring from him, at the same speeds. 0 = toward the court, where he lands: it bounced up through him (7 to 9 frames, up to 24 cm deep in the 1v1; 17 cm clear at 1). Today's hang has no such fault and is not touched |

Both hands take the iron the same way in both. Also new at `anim.rigExtras` 1, in both: the hands come off over the top of the bar 0.05 s before he drops. Numbers by eye: `RIM_TURN` and `RIM_GRIP` in
`lib/babylon/anim/rimReach.ts`. `hoops.dunkNoTurn` stays 0 for good: the owner saw both on 2026-12-26 and liked the turn better.

## The phone's monsters: one painted map (lane/monster-bar, 2026-12-26)

`art.monsterOne` (0 = today, unchanged). With it on, a phone draws the four storm-born bodies with their own light material
(`lib/babylon/creatures/stormLean.ts`): one map with hollows, cracks and glow painted in, lit at the corners, drawn before the court. A computer
keeps the four maps. The look numbers are `LEAN` in that file; the paint's strength is at the top of `scripts/creatures/storm/phone.mts`.
Given up on a phone: relief that moves with the light, and shadows falling on the body. The court's wet pattern (`story.ch2FightLight`) is one
small map made once. What looks down at the court catches a little red light on a computer too (`STORM_BOUNCE` 0 → 0.42), so raised hands are not black.

On a phone the bodies are also kept out of the shadow map (`lib/babylon/scene/phoneCasters.ts`, by name; the soft dark under their feet stands in),
and their files were thinned: `relay.py` (fewer points for the same triangles) and `lighter.mts` (the flattest stone first). Triangles before → after:
Downpour 4,908 → 3,175, Drizzle 1,288 → 1,029, Gust 2,530 → 1,619, Storm Skitter 1,357 → 1,084. No knob of their own.
The danger disc and the lock-on ring no longer cast a shadow anywhere (`LightRig.ts` NEVER_CAST). That one is live today and has no knob.

## boards-fun: the board sports pass (2026-12-21; owner: "way more and way better tricks, it needs to be more fun")

| Knob | Default | What it does |
|---|---|---|
| `boards.styleV1` | 1 | Skate, snow and surf: the trick book, the SPECIAL meter and the mixed line (`core/boardStyle.ts`). 0 = the scoring before, and no SPECIAL trick |

The numbers beside the code (`STYLE` in `core/boardStyle.ts`). All are new and unfelt.

| Number | Value | What it does |
|---|---|---|
| `firstBonus` | 0.5 | A trick's first landing in a run pays 50 % more and reads NEW |
| `fillBase`, `fillPerDifficulty` | 0.08, 0.02 | What a clean landing adds to the SPECIAL meter: a varied run lights it in 6 to 10 tricks |
| `fillRepeat`, `fillSketchy` | 0.4, 0.5 | A trick already landed, and a sketchy landing, fill that share |
| `idleSec`, `fadePerSec` | 5 s, 0.06 | The meter fades after 5 s with no trick. A bail empties it |
| `specialSec`, `specialMult`, `specialExtendSec` | 12 s, 1.5, 1.5 s | Lit: how long, what every trick pays, and the time a clean landing gives back |
| `familyStep`, `familyMax` | 0.1, 0.3 | Spins, flips, grabs, rails and ground moves: each new family in one chain pays the next landings 10 % more, up to 30 % |

New tricks, all reached by pressing the same trick again in the air (`core/boardTrickUps.ts`): 20 in all. Eleven are plain
upgrades (a 720 shuv-it, Japan 180 and 360, a power method, a backside 1080, a 1080 melon, Japan 360 and 720 on snow, a rodeo 900,
a stalefish 180). Nine are SPECIAL: offered only while the meter is lit (quad kickflip and heelflip, backside and frontside 720, a
900 indy, a frontside 1260, a 1260 indy, a cork 1260, an alley-oop 540, a 720 air). No rider goes head over heels in any of them.

Scores go up: one landing can pay up to 2.93 times what it did (`STYLE_MAX_MULT`). The server's ceilings for skate, snow and surf
are raised by the same factor (`lib/arena-score-integrity.ts`). The win targets of the three modes are NOT changed, so a win is
easier to reach than before: the owner's call.


### Library demo: the working muscles lit while it moves (LIBRARY slice 1, 2026-12-26)

| Knob | Default | What it does |
|---|---|---|
| `library.musclesLit` | 1 | 1: on an exercise's Demo, the muscles it works are tinted on your athlete while the loop plays (main strong, the others softer, one warm red, the `muscle` token; clothes fade over a main muscle and the skin under them is drawn there), with a Muscles switch and a Main / Also legend under the stage. 0: the Demo as before. No extra draw and no texture; one small vertex buffer per body part. Painted zones on skin and clothes, not anatomy: that is slice 2. |
| `anim.plantDownOff` | 0 | 1: on the exercise library stage only, a leg whose knee joint is under 0.16 m (kneeling or lying) holds no foot plant, so floor flows are not dragged. No game mode body is marked, so games are unchanged either way. Ships 0 until the owner has seen before and after. `lib/babylon/anim/FootPlanting.ts PLANT_DOWN_OFF_ON` |

## rig-dunk-release: `hoops.madeBallClear` covers a dunk without a hang too (lane/rig-dunk-release, 2026-12-26)

| knob | ships | what it does |
|---|---|---|
| `hoops.madeBallClear` | 0 (as before) | At 1 it now also acts after a dunk nobody hung from, **on every body, today's too**. The ball leaves the net straight away from the dunker at 2.6 m/s (a dunk's drift was 0.9, a showtime's 1.2; the poster's 2.6 stays), or it falls on his arms 0.1 s after the net. It falls at the same speed. After a finger body's hang it does what it did, after today's own hang nothing |

Replayed on 70 dunks recorded in the 1v1 (today's body, him, her): the ball touched the dunker in 62, and in 8 with this; in 7 of those 8 it is still in the net beside him, which no way out can change.
The number is `MADE_BALL_PLAIN_DRIFT` in `lib/babylon/hoops/madeBallWay.ts`, by eye and by that replay. Turn it on together with `anim.rigExtras`.

## rig-dunk-release: a standing dunk keeps its ball (lane/rig-dunk-release, 2026-12-26)

| knob | ships | what it does |
|---|---|---|
| `hoops.standDunkHolds` | **1 (changes today's game)** | 1v1 and 3v3. A short lean of the stick with the dunk button was also read as a jab during the 0.22 s squat: the ball stayed behind, 0.95 m up, while he flew to the rim without it, and it flew up into the ring by itself. He also drifted up to 35 cm in the squat and jumped back to where he had pressed. 1 = no jab while he shoots, gathers, spins or dunks, and the flight begins where he stands. 0 = as it was |

### court-look: each court its own floor and a real night on the rooftop (group "Courts · look", lane/court-look, 2026-12-26)

| knob | ships | what it does |
|---|---|---|
| `court.ownFloor` | **1** (was 0) | 1 = Blossom Park, Orbit, the Canopy Court and the Night Rooftop each take their own floor, paint area, lines, border and kerb, in every basketball mode. The same canvas is painted: no draw, mesh or texture is added. Venice keeps its blue. On Blossom Park the player's ring gets a dark edge, on the ring's own canvas. 3-Point and Dunk Duel no longer lay their old blue sheet over a picked court |
| `court.rooftopNight` | **1** (was 0) | 1 = the Night Rooftop is a real night: sky, roof and walls dark, four lamp heads behind the hoop, their light in a pool on the court, the players' own light as strong as before. The rooftop takes its own dark floor with it. In the Dunk it replaces the beach light the rooftop had there |

Both are read when a game loads. On since 2026-12-27: the owner saw the sheets and said "I like them. Turn it on". 0 puts the old blue and the lilac
evening back. A player's own court art lies on top of the new floors as it did on the blue. The colours are `COURT_PAINT` in `lib/babylon/nexus/courtPaint.ts`; its test holds each line at 4.4:1 or more against its floor
and paint area, the ring and the ball no harder to see than on today's blue, and every two courts apart for full, red-weak and green-weak sight. The
night is `ROOFTOP_NIGHT_HOUR`, `ROOFTOP_NIGHT_SKY`, `NIGHT_SHARE` and `LAMP_POOL` in `rooftopNight.ts`.
The Dunk Contest's gym follows on its own branch.

```
ENTRY=../court-look/entry.mjs node scripts/probes/hoops-gap/build.mjs <site> look --dev; node scripts/probes/hoops-gap/serve.mjs <site> 3996
LOOK=1 PAGE=http://127.0.0.1:3996/look.html OUT=<dir> LOCATIONS=rooftop,orbit PROFILES=landscape,desktop TAG=new FEEL='{"court.ownFloor":1}' npx tsx scripts/probes/court-hours/shots.mts
PALETTES=<json { "rooftop-a": { floor, key, line, apron, kerb } }> ...the same             # try a paint on the frozen frame, no rebuild
WHO=red FACE=1 ...the same                                                               # a deep-skinned player, his face from 0.95 m
```

## The real PRQ (lane `prq-real`, 2026-12-27)

| Knob | Ships | What it does |
|---|---|---|
| `prq.realOn` | 0 | 0 = the PRQ exactly as today. 1 = six ratings from real body results (`lib/prq-real/`, `docs/PRQ-REAL-PLAN.md`). No screen reads it yet, so 1 changes nothing today |

Update, step 3 and step 6 (same lane, same day): `prq.realOn` 1 now changes games. The old PRQ starts from random numbers, and at 1 no game reads it:
everyone plays at READY (`docs/PRQ-REAL-PLAN.md` section 7 lists each place). Still 0.

| Knob | Ships | What it does |
|---|---|---|
| `prq.casualOn` | 0 | 1 = a real Jump, Speed or Strength over 75 raises finishing, speed or defense a little in casual 1v1 and 3v3. Never lowers anything, never in ranked, staked, arena, challenge, online or party runs |
| `prq.casualPoints` | 10 | How many builder points a 99 adds (75 adds none). First value, for the owner to feel |

### phone-cloth: whole shirts, and picked courts inside the phone's draw row (lane/phone-cloth, 2026-12-28)

| knob | ships | what it does |
|---|---|---|
| `perf.courtPhoneSet` (group "Perf · play phone") | **1 (speed only, the picture is the same)** | Phones only. The trees of Blossom Park and the Canopy Court and the bulbs, wires, posts and towers of the Night Rooftop are drawn by a few merged meshes, a draw a colour, instead of a draw a ball of blossom. A tree the camera fades puts back its own quarter of the ground while it fades. 0 = as before |
| `art.clothWhole` (group "Art · players") | see the row in `knobs.ts` | At 1 a shirt and shorts are no longer pulled toward the camera. That pull grew as the player got smaller on the screen: in a phone's 1v1 it was centimetres, so the shorts showed through the shirt, a sleeve through itself and the shirt through a braid. No draw is added. Read when a body is dressed |

1v1 on the phone tier, the worst frame of 3 s of play, against its row of 126 draws, sideways / upright:

| court | before | with `perf.courtPhoneSet` 1 |
|---|---|---|
| Venice Beach | 99 / 93 | the same |
| Blossom Park | 179 / 126 | 96 / 91 |
| Canopy Court | 182 / 142 | 100 / 100 |
| Orbit | 66 / 66 | the same |
| Night Rooftop, night on | about 137 / 111 | 94 / 90 |

3-Point on Blossom Park sideways, one frozen frame: 277 to 217 (row 264). `lib/babylon/nexus/courtPhoneSet.test.ts` counts every court a player can pick against
the row, all its trees and lights in view; a new court fails there until it has been counted.

```
ENTRY=../grade-rig/sweep-entry.mjs node scripts/probes/hoops-gap/build.mjs <site> cloth --dev; node scripts/probes/hoops-gap/serve.mjs <site> 3995
PAGE=http://127.0.0.1:3995/cloth.html OUT=<dir> MODES=onevone LOCATIONS=blossom PICS=3 npx tsx scripts/probes/phone-cloth/cloth.mts     # the set on and off, one frame
... MODES=onevone,threevthree,skateboard                                                                                             # the shirts, every variant
... PICS=4 CLOSE=1.1                                                                                                                 # the shirts from 1.1 m, six sides
```
