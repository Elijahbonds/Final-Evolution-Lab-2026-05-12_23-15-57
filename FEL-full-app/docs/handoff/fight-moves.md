# Hand-off: lane fight-moves (better attacks, better dodges and rolls)

## 2026-12-29, later: OFF again by default (owner), and never in Karate Endless

`combat.modeStrikesV1` and `modeDodgesV1` ship 0, built: `docs/OWNER-DECISIONS.md`, "Karate Endless". The note below is how they were switched on earlier the same day.

## 2026-12-29: SWITCHED ON: the new strikes and dodges in the horde, versus, mixed, Showdown and Duel (the commit that carries this note; CI: see its check on GitHub)

`combat.modeStrikesV1` and `combat.modeDodgesV1` 0 -> 1: constant, knob row, panel page and test together, nothing else, so it can be taken back alone (or set both to 0). The owner said yes in this lane's
own session on 2026-12-29, after the numbers and the film below. **For the coordinator:** please enter it in `docs/OWNER-DECISIONS.md`. The code before it, `5bf6d057`, is green on GitHub to the end.
Still open, and said to the owner before the yes: a real phone, the frame time in these modes, the horde past its third wave. `combat.lockFeet` stays 0.

---

## 2026-12-29: new strikes and dodges in the horde, versus, mixed, Showdown and Duel, OFF behind two switches (the commit that carries this note; CI: see its check on GitHub)

**CI:** the switch-on for the Adventure, `611243ead`, is green on GitHub to the end.

`combat.modeStrikesV1` and `combat.modeDodgesV1` are 0 and wait for the owner's eye. `assumption:` they are switches of their own, not the Adventure's three, because those are on now and the owner has
seen no film of these modes. Film: `modes-versus` (versus, today beside new). They can be switched one by one.

**What a player would notice.**
- **Blows reach** (strikes). A punch or kick that hits is drawn in to where it touches, and out again; both fighters. Today it lands from up to a metre away, in the air. A miss still misses.
- **An attack out of a roll** (strikes; horde, versus, mixed). Light is the rising punch, heavy the rush. Today a press in a roll lands unseen inside the roll and its protection (versus, mixed), or is refused (horde).
- **Dodges go the way they travel** (dodges): a shoulder roll or a lunge ahead, a sidestep, a step back with the eyes on the rival. Today it is one duck, or a run toward the rival, whichever way; Duel shows nothing.
- The eight stick strikes are not needed here: these modes have three strike buttons and reach all 21 strikes already.

**Tried and taken back:** really moving the player in for each strike. The pad bot then won 95 % of versus matches instead of 65 %, and 94 instead of 58 % in mixed, because every link of a string stayed in
range. So the reach is a picture: nobody stands, hits or misses differently.

**Bot fights, off -> on** (`modebots.ts`, 1,500 matches a side on fresh seeds): versus 62.8 -> 62.7 % won, mixed 56.9 -> 57.1 % (±1.8), length the same. In Showdown and Duel nothing but the picture changes,
so there is nothing to compare. the horde, really running
(`hordebot.mts`, 4 runs a side, 40 s each, the first three waves): 29 knock-outs in every run, off and on; blows taken 1 and 2 in all. A first look had the best hit streak at 18 off
and 11 on; six fresh runs a side (30 s) put it at 12.5 and 11.8, so that was mostly chance. What is left: a few more misses, 16 of 228 swings off and 22 of 240 on (26 of 254 before light became the rush when nobody is
in the rising punch's reach). Too few runs to call either way. Later, harder waves were not measured.

**Two faults found on the way, repaired:**
- the turn that aims a strike (on since `d8ec58f1`) could stay in part on a body whose guard clip does not move the hips; it now comes off before the animations run;
- the modes' ground lock holds the hips at 45 % of their height, so a body on its back hung 0.3 m in the air. The new roll is let through (`importSanitizer.ts` `lowHips`), nothing else.
  **For the coordinator:** any other clip that lies lower than that is held up the same way in every mode that uses the lock. Not measured, not touched.

**TUNED, new numbers (all behind the switches):** the drawn-in step is at most 1.1 m and 10 m/s, and two middles come no nearer than 0.95 m; a press counts as out of a roll for 0.25 s; a dodge's clip runs 0.1 s past the dodge.
**How:** `combat/modeForms.ts` (new, pure), `anim/combatTree.ts` (draws it), marked lines in the five modes and in `combat/difficultySim.ts`. Test: `combat/modeForms.test.ts`, on the hero's skeleton. Rulers: `versus.mts` (now with
`PLAN`, `SIDE`), `modebots.ts`, `hordebot.mts`.
**Known:** while a body is drawn in, the ring at its feet stays where the fighter really stands. A staff swing and a picked style's own moves are not drawn in (not measured).
**Not covered:** the held heavy (charge) and a strike off a full run: these modes have no sprint, and the charge waits for lane/open-fire's button. **Not checked:** a real phone, frame time in these modes.

---

## 2026-12-28, 22:15Z: SWITCHED ON: strike forms, dodge forms, stick strikes (the commit that carries this note; CI: see its check on GitHub)

`combat.strikeFormsV1`, `combat.dodgeFormsV1` and `combat.stickStrikesV1` are 1: constant, knob row, panel page and test together, nothing else in the commit, so it can be taken back alone.
Approved by the owner on 2026-12-28 (`docs/OWNER-DECISIONS.md`). All four conditions of the entry below are met: `64d40c24` is green on GitHub to the end (38,449 unit tests, suites, build).
`combat.lockFeet` stays 0. To go back: the three knobs at 0; the old fight fingerprints still match there.

**What a player notices.** Strikes stop in front of the enemy and reach them; a press at a full run, out of a dodge or held is its own attack; a locked dodge is a shoulder roll, a sidestep, a backstep or
an air tuck; a stick direction with light or heavy throws eight more strikes. **For lane/open-fire:** the help text can show `STICK_STRIKES` now; the held heavy (charge) still needs your `attackHeavyHeld`.
**Next:** the same strikes and dodges in the horde, versus, mixed, Showdown and Duel, behind these switches.

---

## 2026-12-28, 22:00Z: the new strikes and dodges tuned to today's difficulty; the switch-on waits for a green GitHub

**Owner, 2026-12-28:** strikes, rolls and stick strikes approved ("I approve all 3", `docs/OWNER-DECISIONS.md`), the camera behind a big enemy first. The coordinator's conditions:

| condition | state |
| --- | --- |
| a hero behind a big foe is seen | done (`8a9f65cb`) |
| bot fights within 10 % | met after tuning, one figure a little over in the player's favour (below) |
| phone frame time at most 5 % over today | met: 36.0 ms a frame against 35.6 in the game before this lane (+1.3 %), and 34.7 with the switches off (+3.8 %) |
| GitHub green | waiting for `64d40c24` |

The switch-on is the last commit, `combat.strikeFormsV1`, `dodgeFormsV1`, `stickStrikesV1` 0 -> 1 with constant, row and test. If the newest commit here is this one, they are still 0.

**Bot fights, 1,200 a side on seeds never used for the tuning, six foes standing otherwise in every fight** (`bots.ts` with SPREAD, `bots-sum.py`): off -> on

| | won | length | dealt a second | taken a second |
| --- | --- | --- | --- | --- |
| normal play | 22 -> 23 % (+5 ±8 %) | -3 % | +2 % | +3 % |
| stick strikes used | 20 -> 22 % (+13 ±8 %) | -2 % | +5 % | 0 % |

**TUNED (from, to, why):** step into a strike 8 -> 10 m/s and its extra wind-up 0.08 -> 0.03 s (with the first numbers the player won a third fewer fights against six foes);
sidestep 1.95 -> 2.5 m (the short one left the player in reach); a stick strike on the light button 16 -> 18 stamina.
**Phone figure:** main-thread time on a phone profile with the CPU 4 times slower, software graphics, 4 rounds in turns (`cost.mts`). Single runs differ by up to 7 ms, so it is a pass, not a
precise number. The graphics chip and a real phone were not measured.
**Film:** `computer-far` is new: the game before this lane above the switches on. Today the hero runs through the brute; on, three punches land from in front.
**Tests changed:** those about the fight before the forms now set the three switches to 0 themselves; no expected value changed, and the old fight fingerprints still match at 0.
**For the coordinator:** `lane/join-13` at `908ec910d` also fails `nexus/courtPhoneSet.test.ts` (the three new courts are not counted there); the fix is `f1c08aefd` on `lane/decisions-1228`, merged here.

---

## 2026-12-28, 22:00: hits move the enemy; the film of real hits (the commit that carries this note; CI: see its check on GitHub)

**What a player notices (on, a repair).** A foe that takes a launcher flies: 2 m up and 2 m back, and comes down again. It never did at the end of a string. The rules said "launched" and
counted the foe as in the air for 0.9 s while its body stood on the spot: a foe still reeling from the blow before was in the stunned state, and the ground step wiped the push. Old,
in the game before this lane. A brute still stands its ground. The player is left as before (moving them too broke Chapter 1's scripted run and the ring's fairness test).
- `movement/index.ts` applyImpulse, one marked change; tests in `combat/dash.test.ts`; ruler `scripts/probes/fight-moves/launch.ts`.
- **Bot fights, before and after:** three foes 11.8 and 12.0 s, damage taken 1.12 and 1.20 a second (±0.09); six foes 29 and 30 of 120 won, 2.18 and 2.07 (±0.18). Time and damage dealt are within
  5 %, damage taken within 7 %.

**Film of real hits, live enemies, nothing held still, six pictures a row:** `computer-hits` (side camera: a string that launches a skitter, then two heavies on a brute; today above new) and `phone-hits`
(game camera, upright). `combat.react`, `feel` and `koBurst` at 1 added little to see in the same film, so I do not recommend them for this.

**For lane/open-fire, a finding:** with a lock on a living foe in reach, A in the air is always the homing attack and never the take-off, whichever way the hero faces. A fused player must let go of the
lock to fly. The yard's 60 s script (`host/sandboxScript.ts`, yours, one marked line) now lets go first: all beats in 40 of 40 seeds, where it was 22 of 40. Players may need the same hint.

**Tests changed:** none relaxed. The script line above; tests added for the launch.
**Not checked:** a phone's frame time; the launch in the royale and Chapter 2 on screen.
**Next:** `combat.strikeFormsV1` and `dodgeFormsV1` in the other fight modes, once the owner has answered for the Adventure; a picked style's own moves; Duel's weapons.

---

## 2026-12-28, 21:15: the horde, versus, mixed, Showdown and Duel: the blow is out when it lands (the commit that carries this note; CI: see its check on GitHub)

**What a player notices (on, a repair of the picture; switch `combat.strikeSyncV1`, 1).** In all five modes the damage used to land before the punch or kick was out:
about 40 to 60 ms early for a jab, 90 to 150 for the heavy and the uppercut, 250 to 365 for the big spins; and the cross and the heavy pointed 37 and 45 degrees beside the foe.
Now the fist or foot is out, and points at the foe, on the frame the hit lands. **Showdown and Duel also played four clips for all 21 strikes**
(they told the body only light, medium, heavy or finisher), and a chained strike of the same weight did not start again. Each strike plays its own clip now.

**Fights do not change.** No hit, damage or timing was touched. In versus and mixed the end of a strike's clip gives control back, so the follow-through is stretched to end
exactly when it did: all 21 strikes hold the body for the same number of frames as before, and in the running versus and mixed modes the player's strikes took the same frames in both builds.
So there is no bot fight to compare; the ten fight suites pass (`combat`, `combat-anim`, `combat-ai`, `combat-movement`, `duel-mode`, `showdown-mode`, `karate-neo`, `karate-clash`, `mixedcombat-depth`, `fight-balance`).

**Seen running, old build beside new, the same presses** (`scripts/probes/fight-moves/versus.mts`): all five modes. Showdown: a rival's strikes all showed as a hook before, as a heavy and a
jab now. Duel: a roundhouse stood in for the back kick.
**How:** `combat/strikeReads.ts` (new: the measured clips and the two sums; the Adventure reads the same file), `anim/combatTree.ts` (pace and turn), small marked lines in the five modes.
Table of every strike: `npx tsx scripts/probes/fight-moves/modes.ts`. Test: `combat/strikeSync.test.ts`, on the hero's skeleton, every strike at each mode's hit time.
**Not covered:** a picked fighting style's own moves (not measured, left at their own pace); weapons in Duel (they keep their weight's clip); the new strike and dodge forms in these modes (not started).
**Not checked:** a phone, frame time.

**CI:** `a31dcb586` is green on GitHub to the end.

---

## 2026-12-28, 20:40: a hero behind a foe is seen; join-13's three red tests (the commit that carries this note; CI: see its check on GitHub)

**Merge this soon: `lane/join-13` at `908ec910d` fails three tests in `combat/winConditions.test.ts` (measured here on the merged tree).** They hold fingerprints of fights "as before",
and my roll repairs and the kept press that follows the stick change fights on purpose. With exactly those three undone, all four old fingerprints came back, so nothing else in the merge
changed a fight. I took three of them again and wrote why beside them.

**The hidden hero, repaired, on.** Two causes: the see-through rule rebuilt its list of what may block the view once a second, so a foe that had just
arrived stayed solid; and it never looked at the last metre before the hero, where a foe stands in a fight. A skinned foe was never looked at at all. (The "today"
row showed a clear foe by luck of timing.) Now foes are registered as whole bodies: one that covers the hero's chest, or two of head, chest and hips, goes
see-through whole, in the story, the yard, Chapter 2's shadow and the royale's rivals.
- Measured in the running yard, string from 3 m: the hero was hidden for 25 frames of 74, now 7 at the most (0.12 s).
- TUNED (new): a foe clears in 0.08 s; scenery keeps 0.18 s. Alpha and hold are the shipped ones.
- Files: `core/OccluderFade.ts` (shared), one marked line each in `world/view.ts`, `AdventureMode.ts`, `AdventureBRMode.ts`. Test in `OccluderFade.test.ts`.
- Film: `computer-far`, now six pictures a row. The hero still runs through the foe: that is `combat.strikeFormsV1`, with the owner.
- Not looked at on screen: the shadow, the royale. A foe's see-through costs up to three ray tests a foe every third frame; not timed on a phone.

**CI:** `eb673c67` is green on GitHub to the end, build included. Near tests here: 1,317 passed, type check clean.
**Next:** the film of real hits (shot, but from behind the foe's answer hardly shows), then karate horde, versus, showdown, duel, mixed.

---

## 2026-12-28, last: take this sha, not the ones before it; locked footwork ready for lock-swarm (CI: see the check on GitHub)

**A bug of mine, repaired here. `eb673c67`, `d251cff6` and `3064cd4d` all carry it, switched on.** The twist that turns the chest to the enemy while the legs run was added
again on every frame, on the spine bones the running clip does not drive. A strike or a guard on the run at someone off to the side would slowly wind the
chest round. It holds one twist now and lets all of it go. The film of the locked footwork showed it; `body/fightBody.test.ts` fails without the repair (the chest went
through a full turn). It could show in today's shipped fights, so please merge this sha or a later one.

**For lane/lock-swarm: no new clips are needed.** With your `combat.lockFeet` on, my layer runs the legs the way the body goes (left, right, back-pedal) and keeps the chest and
the fists on the enemy: film `knob-lock-feet` (now, then on; right, left, back). It was filmed at today's locked pace; not yet at your slower side and back paces.
What to remove on your side is in the first entry of this evening, below.

**Cost.** One fighting body on the hero's skeleton, whole tick with animation, no drawing: 0.234 ms a frame with the fight layer, 0.194 without, on the cloud machine. A phone was
not measured.

**CI so far:** `1f329be1d` failed on the two layering tests repaired in `eb673c67`; type check, lint and unit tests passed on `eb673c67`, suites and build were
still running when this was written. Near tests here: 977 passed, type check clean.

**Films now:** `computer-far`, `computer-rollIn`, `phone-string`, `knob-stick-strikes`, `knob-lock-feet`.

**Questions only the owner can answer, each with a film:** strike forms on (`computer-far`: stops the hero running through enemies)? dodge forms on (`computer-rollIn`, third row)? stick strikes
on (`knob-stick-strikes`)? I recommend yes to all three; six-foe bot fights with all three on are won as often as today (28 of 120 both).
**Next:** the other fight modes in the order of the older notes (karate horde, versus, showdown, duel, mixed): not started. Phone frame time. Coast, hub, battle royale, sanctuary.

---

## 2026-12-28, night: strikes point at the enemy; the step that goes through the enemy (the commit that carries this note; CI: see its check on GitHub)

**What a player notices (on, a repair of the picture only).** Every punch and kick now points at the enemy on the frame it hits. The cross used to land 37 degrees
beside them, the heavy 45, and the spinning back kick with the leg pointing away (175; the low sweep plays the same clip). Measured in the running yard on eleven strikes: all
within 5 degrees. A test holds every strike of the book within 15 on the hero's skeleton. No hit, timing or damage changes.

**Finding that needs a decision: today's step in carries the hero through the enemy** (film `computer-far`, top row). The step's speed is never taken off after the hit.
A three-punch string begun 2.4 m or more from a skitter, or 2.8 m or more from a brute, ends up to 2.6 m behind it (foe held still, `glide.ts`). Strikes that do
stop in front leave 0.5 to 0.9 m of air, more from beyond 2.5 m (`gap.ts`).
- `combat.strikeFormsV1` 1 repairs both: the hero stops 1.3 m from a brute's middle and 0.9 m from a skitter's, from any distance tried, and the fist reaches the
  skin within about 0.3 m on every strike after the first. A first strike from 2.5 m or more still falls short: the step is no longer than before.
- I tried the stop alone as an always-on repair and took it back, because it changes the balance: against three foes a fight takes 13.2 s where it took 11.8, and the
  hero takes 0.68 damage a second where they took 1.12; against six, 23 of 120 won where 29 were (inside the noise); and a battle royale bot test went red.
- **I recommend `combat.strikeFormsV1` 1 once the owner has seen `computer-far`.** With it on: 12.7 s, 0.87 damage a second taken, 28 of 120 won.

**The stick strikes now work without a lock-on** (knob `combat.stickStrikesV1`, still 0). The film showed they did not: with no lock a sideways or backward stick looks
for an enemy over there, found nobody, and the hero punched the air. Now the stick picks an enemy first, and with nobody that way the strike goes to the one
being fought. For lane/open-fire's help text: they need an enemy near, not a lock. The air hook is tested but not filmed.

**Films** (`docs/handoff/fight-moves-film/`): `computer-far` (today, new, strike forms on), `computer-string`, `computer-rollIn` (today, new, dodge forms on), `phone-string`,
`knob-stick-strikes` (seven of the eight, side camera).
**Not checked:** frame time, a real phone, coast, hub, battle royale, sanctuary, a human partner and human foes on screen.
**Next:** the clips lock-swarm asked for (side run left and right, back run, chest twist), frame time, then karate, versus, showdown, duel and mixed.

---

## 2026-12-28, later: the roll repaired, eight strikes on the stick, bot fights (the commit that carries this note; CI: see its check on GitHub)

**What a player notices (on, repairs).** A punch pressed during a roll comes out as the roll ends; it was thrown away. The roll no longer stops dead: it eases
out and the run takes over. The body stays on the floor in the roll and the backstep (the old duck went 14 cm through it, the lean 12 cm). A roll keeps
one movement; a roll to the back corner used to change to the other clip half-way.

**Decision by decision.**
1. After a dodge, light = the 13-damage rising punch and heavy = the 29-damage rush (knob `combat.strikeFormsV1`, 0). Tested.
2. The eight strikes are reachable behind `combat.stickStrikesV1`, 0. **For lane/open-fire: the table is `STICK_STRIKES` in `combat/strings.ts`; read it for
   the help text.** The input side is already wired in `combat/index.ts`; pad, keyboard and touch reach it through the same stick (read in the code, only the stick itself was tested).
3. The three roll faults are repaired, on, with tests (`combat/dash.test.ts`, `body/fightBody.test.ts`).

| strike | when | press |
| --- | --- | --- |
| roundhouse | first press | sideways + light |
| spinning back kick | first press | away + light |
| spinning elbow | first press | sideways + heavy |
| high kick | second press | toward + light |
| rising punch | second press | away + light |
| whirlwind | last press | sideways + light |
| spiral launcher | last press | sideways + heavy |
| air hook | foe in the air | any way + light |

No press that already meant something changes: toward + light still opens with the jab, toward + heavy is the rush, away + heavy the special.

**Tuned numbers, flagged.** The roll's push: 7.4 m/s all the way, then 0, to 8.8 easing to 3.6 (`ROLL_PUSH`); same time and protection, the whole way within 15 cm
of before. A stick strike on the light button costs 16 stamina (new; light 10, heavy 22), because it hits for 13 where a light hits for 6.

**Bot fights, before and after** (`scripts/probes/fight-moves/bots.ts`, a true build of the old code beside this one):

| | three foes, 200 fights: seconds, dealt/s, taken/s | six foes, 120 fights: won, dealt/s, taken/s |
| --- | --- | --- |
| before the lane | 11.8, 17.2, 1.04 ±0.09 | 28, 6.9, 1.94 ±0.15 |
| shipped now | 11.8, 17.2, 1.12 ±0.09 | 29, 7.1, 2.18 ±0.19 |
| strike forms on | 12.7, 15.9, 0.87 | 28, 6.5, 1.69 |
| dodge forms, strike forms, stick strikes all on | 12.5, 16.0, 0.96 | 28, 7.0, 2.06 |

Difficulty is the same. The strike forms deal about 8 % less in short fights, from the longer step in. The bot hardly ever dodges a hit through the protection
(under 0.1 a fight), so these fights say little about the dodge windows.

**Finding for the coordinator, not mine to change: every body from `CharacterLibrary.spawn` is drawn as a mirror image.** Lines 506 to 508 set the model's root turn and
scale, and that drops the importer's left-right conversion. In the files the Right bones are on the body's right (`scripts/probes/fight-moves/sides.ts`, four models);
in the running Adventure they are on its left. So a right-hander fights left-handed. It is shared by every mode that spawns this way; I measured only the
Adventure. Changing it would flip every tuned movement, so it needs a decision. **For lane/magic-fx: use the bone named in the cast table; it is the hand
that throws, and it is on the hero's left on screen.** My sidesteps now allow for it.

**Films:** `computer-rollIn`, `computer-rollRight` (today, new, and the dodge forms), `computer-string`, `phone-string`, `phone-cast`.
**Seen on film, not repaired:** with the dodge forms a roll toward a foe can carry on through its body.
**Tests changed:** `strikeForms.test.ts` and `fightLook.test.ts` each had one assertion that wrote down a fault as the rule (the press dropped, the dead stop); both now
ask for the repair. **Not checked:** the stick strikes and strike forms on film, frame time, a real phone, coast, hub, battle royale, sanctuary.
**Next:** film those, the strikes that land short, the clips lock-swarm asked for (side run, back run), then the other fight modes.

---

## 2026-12-28, evening: the fight is on the body, proven in the running mode (the commit that carries this note; CI: see its check on GitHub)

**What a player notices.** In the Adventure the hero really punches, blocks, ducks, lunges and casts. Before, enemies lost health while the hero stood
with hanging arms. On the run the legs keep running and the top half fights. Damage, timing and difficulty are the same.

**Proof.** One scripted pad fight, the same presses, on a build of the code before this lane (`40b994c0b`) and on this one, real modes, frame by frame.
The clip with the most weight on the hero's body:

| frames where the hero... | old, yard | new, yard | old, story | new, story |
| --- | --- | --- | --- | --- |
| swings (7 swings; 6 in the story) | idle, walk, jog, run | jab, cross, hammer, uppercut | idle, walk, jog, run | jab, cross, hammer |
| holds the guard | jog, run | `karate_block` | idle, run | `karate_block`, `karate_guard_impact` |
| rolls | no roll thrown | no roll thrown | sprint, walk, idle | `karate_roll`, `karate_lean_dodge` |
| dashes | jog, sprint | `karate_dash` | sprint, jog, walk | `karate_dash` |
| casts (2) | run, sprint | `karate_cast_throw` | none thrown | none thrown |
| hits landed, knock-outs | 9, 3 | 9, 3 | 6, 0 | 6, 0 |

The fist is within 8 cm of its furthest reach on the frame each hit is resolved. (The strikes are the captured `karate_mc_*` versions.) The fights were
stopped at 420 and 600 frames, not fought to the last foe.

**Found by the proof and repaired:** a strike clip shorter than its move let the body fall back to the idle up to 0.18 s early (the hammer). It now holds its
last frame until the move is over. `adventure/body/fightBody.test.ts` runs the hero's real skeleton and fails without this.
**Why the earlier proof showed 0 swings:** the rig's page address made the mode open the paused story in place of the yard. Fixed with `face=yard`.

**Switches.** `combat.fightBodyV1` 1 (repair). `combat.faceFoeV1` 1, new, the coordinator's decision 4: the turn to the target and the kept press that follows the stick.
`combat.lockFeetV1` is gone: see the next line.

**For lane/lock-swarm (decision 5).** My half now reads your `combat.lockFeet`; the row, the pace and the facing in the air stay yours. When we meet, please remove
from `movement/view.ts` your `LockFeet` clip choice and body turn (the `feetOn` block) and `LockFeet`/`lockStep` in `movement/lockFeet.ts`; keep `lockedPace`. My
`fightLook.ts` turns the legs and keeps the chest on the foe. The knob is read there through a constant, because `knobs.test.ts` wants a row for every
literal and the row is on your branch. The fast side run and back run you asked for are not made yet.

**For lane/magic-fx.** The cast table below holds in the running mode: `karate_cast_throw` is on the body on all 22 frames of both casts. On the phone film the
throwing arm goes out wide to the right on release; I will look at that clip next, the release frame and the hand stay as in the table.

**Files moved:** `combat/fightBody.ts` is now `adventure/body/fightBody.ts`, and `combat/fightNotes.ts` is new: a pure simulation file may not reach Babylon, and two
guards were red for it. No guard was changed. Tests changed: `knobs.test.ts` (rows above), `fightLook.test.ts` (one case added, the lock case switched without the knob).

**Films:** `docs/handoff/fight-moves-film/`, today above new: `computer-string`, `computer-guard`, `computer-rollIn`, `phone-string`, `phone-cast`. The game camera is
cropped in on the fighters; the enemy is held still for the film, except in `computer-guard`.

**Not checked:** frame time, coast, hub, battle royale and sanctuary (they share the hook), a human partner and human foes on screen, a real phone.
**Next:** decisions 1 to 3 (heavy after a dodge = the rush; the string table; the three roll faults), then bot fights and the short strikes.

---
(Older notes. Where they say "not proven" or name `combat.lockFeetV1`, the entry above replaces them.)

Written 2026-12-28 for a new session that starts from GitHub only. Branch `lane/fight-moves`, port 4005, app in `FEL-full-app/`.

## Read this first: what is proven and what is not

**The missing strike, guard and dodge clips are NOT proven in the running mode. They were only read in the code.**
Read: `adventure/movement/view.ts` was the only caller that plays a clip on a human body in the Adventure, and it asked `movement/look.ts`, which
looks at the movement state (ground, air, grind, stunned, ko...) and never at the fight record. So no strike, guard, parry, dodge or cast clip could play.
A hit reaction and a knockdown did exist there (`karate_hit_react`, `karate_knockdown`).
Tried: one run of the scripted fight on the old code (yard 91 frames, story 2400 frames). It threw **0 swings** in both, so it proves nothing.
The yard had no foe near; the story bot chased wisps and ran off the edge. Both causes were changed in the rig (a warp to the camp, wisps ignored,
a development bundle), and the changed rig has **not been run**.

The repair is written and ships on. **None of its new tests has a known result**, and nobody has seen it on screen.

| check | state |
| --- | --- |
| type check, `294f00973` | passed on GitHub (after `156374502` failed it on one line, fixed) |
| unit tests, headless suites, build, `294f00973` | not finished when this was written (run 52360208745) |
| `1f329be1d` (strike forms, locked footwork, trunk twist) | bundles with esbuild; type check and tests: read the check on GitHub |
| near tests on the old machine | never ran: the job waited 25 minutes in the queue and was cancelled |
| scripted fight on the new code, films, frame time, phone, bot fights before and after | not done |
| new clips | seen only as stick figures on the hero's skeleton, from the side and the front |

## Release frame and hand of each spell (for magic-fx), as it stands

Source: `SPELL_POSE` in `lib/babylon/adventure/combat/fightLook.ts`. The clip is paced so its release falls on the spell's own `castSec`.
So: **on the frame `spell:cast` arrives, the spell leaves `hand`**. `both` = the middle of the two hands. Bone names are the hero's.

| spell shape | clip | clip length s | release s (clip) | release frame at 60 | hand |
| --- | --- | --- | --- | --- | --- |
| bolt | `karate_cast_throw` | 0.56 | 0.22 | 13 | RightHand |
| grab | `karate_cast_throw` | 0.56 | 0.22 | 13 | RightHand |
| cone | `karate_cast_push` | 0.70 | 0.30 | 18 | both |
| wall | `karate_cast_push` | 0.70 | 0.30 | 18 | both |
| nova | `karate_cast_raise` | 0.80 | 0.30 | 18 | both |
| zone | `karate_cast_raise` | 0.80 | 0.30 | 18 | both |
| self | `karate_cast_raise` | 0.80 | 0.30 | 18 | both |
| a held lift | `karate_cast_hold` (1 s loop) | 1.00 | none | none | the right arm is the one held out |

The pacing speeds a wind-up by at most 2, so a short `castSec` starts the clip part-way in; the release still falls on the cast.
The hand and the moment are designed and seen in stick figures. That the spell leaves the hand on screen is not checked.

## Findings: attacks

Frames at 60, from `strings.ts` (`npx tsx scripts/probes/fight-moves/table.ts`). Reach is how far the fist or foot is from the body's middle at contact,
measured on the hero without a browser (`clips.ts`). "Air" is what is left between limb and skin where today's step in stops (70 % of the hit area).
Contact is the clip's own moment, against a wind-up of only 6 or 7 frames: the clips are longer than the moves, so they start part-way in.

| rank | move | wind-up / strike / recovery / cancel | damage | hit area m | reach m | air m | clip contact s | what is weak |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | typhoon, jumpSpinKick | 7 / 7 / 22 / 18 (21, 17) | 36 | 2.4, 2.3 | 0.52 | 1.16, 1.09 | 0.55 | most air; wind-up mostly skipped; feet drag 112 cm |
| 2 | uppercut, uppercutLink | 6 / 7 / 21 / 16, 6 / 6 / 7 / 11 | 36, 13 | 1.7 | 0.30 | 0.89 | 0.32 | shortest reach; feet drag 147 cm |
| 3 | whirl | 6 / 6 / 7 / 11 | 13 | 2.2 | 0.65 | 0.89 | 0.50 | a 0.85 s spin in a 0.32 s move |
| 4 | rush | 7 / 7 / 14 / 15 | 29 | 1.7 | 0.36 | 0.83 | 0.25 | weak clip for a 3.4 m charge; drag 95 cm |
| 5 | airHook | 6 / 6 / 7 / 11 | 13 | 1.7 | 0.37 | 0.82 | 0.23 | cannot be reached (below) |
| 6 | heavy | 7 / 7 / 14 / 14 | 29 | 1.65 | 0.39 | 0.76 | 0.30 | reaches less than the jab; drag 87 cm |
| 7 | hook | 6 / 5 / 7 / 7 | 6 | 1.6 | 0.37 | 0.75 | 0.23 | |
| 8 | jumpKick | 6 / 6 / 7 / 11 | 13 | 2.1 | 0.72 | 0.75 | 0.38 | the standing kick's clip, in the air |
| 9 | airJab | 6 / 5 / 7 / 7 | 6 | 1.7 | 0.45 | 0.74 | 0.20 | the standing jab's clip, in the air |
| 10 | hammer, spike | 7 / 7 / 22 / 19 (21, 17) | 36 | 1.9, 1.8 | 0.63 | 0.70, 0.63 | 0.45 | wind-up mostly skipped |
| 11 | roundhouse, backSpin | 6 / 6 / 7 / 11 (10) | 13 | 2.0, 2.1 | 0.74, 0.81 | 0.66 | 0.40, 0.20 | cannot be reached |
| 12 | jab, cross | 6 / 5 / 7 / 7 | 6 | 1.55, 1.6 | 0.45, 0.48 | 0.64 | 0.20 | sound |
| 13 | kick | 6 / 6 / 7 / 11 | 13 | 1.9 | 0.72 | 0.61 | 0.38 | cannot be reached; drag 104 cm |
| 14 | sweep, spinElbow, elbow | 6 / 7 / 20 / 15, 7 / 7 / 14 / 14, 6 / 5 / 7 / 8 | 36, 29, 6 | 2.0, 1.5, 1.2 | 0.81, 0.50, 0.34 | 0.59, 0.55, 0.50 | 0.20, 0.37, 0.17 | spin elbow drags 148 cm |

Read in the code, not measured live:

- A step in goes up to 1.2 m in 0.1 s (12 m/s; the rush far more), so it glides.
- Kick, roundhouse, whirl, typhoon, backSpin and airHook sit on the book's third button, which the Adventure does not have. open-fire is proving the list and will send it.
- A light hit has no hit-stop while `combat.feel` is 0.
- A press during a roll is dropped, and the after-dodge window (0.3 s) has run out before the roll (0.42 s) ends, so no attack ever came out of a roll.

## Findings: dodges

| dodge | way and time | protected | what is weak |
| --- | --- | --- | --- |
| locked roll | 7.4 m/s x 0.42 s = 3.1 m, again after 0.75 s | 0.26 s | the clip only ducks (head never under 0.52 m) and goes 14 cm through the floor; stops dead at the end; the same for all ways |
| ground dash (no lock) | 9.5 m/s x 0.22 s = 2.1 m | 0.16 s | no body for it at all |
| homing dash (lock, double tap) | 12.5 m/s, up to 0.6 s, stops at 1.5 m | none | no body for it at all |
| perfect dodge | pressed within 0.22 s of the hit | - | already pays: 0.85 s of counter at x1.5 and a slow beat. Nothing on the body shows it |
| locked circling | 6 m/s | - | the forward run plays whichever way the body slides |

Every dodge costs 18 stamina and needs all of it. Behaviour at a wall and a ledge: not measured.

## Done (written, not seen on screen)

1. **`combat.fightBodyV1`, 1, a repair.** Strikes, guard, blocked hit, parry, flinch, reel, roll, backstep, dash and casts are on the body, for the hero, a
   human partner and human foes. Each strike clip reaches its contact on the move's hit frame. On the run the top half fights over the running legs. 0 = as before.
2. **Five new body shapes** in `lib/babylon/anim/authored/fightMoves.ts`: dash and four casts.
3. On without a knob, flagged: a standing fighter with no lock faces who it swings at, so its guard faces them too; a press kept inside a string goes
   to the foe the stick points at, or the nearest as before when nobody is there.

## Half done: new feel, all at 0, waiting for film and the owner

| knob | what it does | flagged numbers |
| --- | --- | --- |
| `combat.dodgeFormsV1` | no stick = backstep, sideways = sidestep, other ways = a roll over hand, shoulder and back, off the ground = a tuck | roll same way and protection, ends at 5.8 m/s instead of 0; sidestep 1.95 m, 0.18 s, again after 0.55 s; backstep 2.0 m, 0.20 s, 0.55 s |
| `combat.strikeFormsV1` | run, after-dodge and charged attacks; a step in that ends where the limb touches | charge up to 0.55 s for x1.5; step at most 8 m/s, up to 0.08 s more wind-up; run strike from 7.5 m/s |
| `combat.lockFeetV1` | locked, the legs run the way the body goes, the trunk stays on the foe | looks only |

The charge reads open-fire's `attackHeavyHeld` (on `origin/lane/open-fire`, `42fd90474`). Until that lands, nothing sends it and a heavy cannot be held.
Left and right of the sidestep, and running the legs backwards at a negative speed, are assumptions: look at the film.

## Next, in order

1. Read the checks for the last commit; make them green.
2. **The proof the coordinator asked for first**: `JOB=prove`, yard and story, `combat.fightBodyV1` 0 beside 1, a scripted fight to its end. It must show swings and
   hits; the summary names the clip on the hero at each strike, hit, guard, roll and dash frame. If it still shows 0 swings, fix the bot in `page.js` first.
3. `JOB=film` and `sheet.py`: today, new and forms, game camera and side. Look at them, tune, and give the owner the today-beside-new film first.
4. Bot fights before and after (`scripts/fight-balance-tests.ts`, `lib/babylon/combat/difficultySim.ts`); frame time; phone; reduced motion.
5. Stronger own clips for the weak strikes at the top of the table; light, heavy, running, jumping and after-dodge attacks that each look different.
6. A visible sign on the body for the perfect dodge; dodge at a wall, a ledge and out of stamina; touch input with open-fire; the book's third button.
7. The same for karate horde, versus, showdown, duel and mixed combat: not started.
8. Recommend which phase 3 switches (`combat.bars2, feel, ultimates, clipStingers, bars, react, lockHud, energy, cutins, koBurst, audio.p6CombatLayers`) and waves'
   `advWin.*` (`origin/lane/land-waves`) to turn on: no recommendation yet, none was tried.

## What the coordinator decided

- "Prove it first in the running mode (which clip is on the hero's body at the strike, guard and dodge frames, story and yard, a finished scripted fight), because a read alone has fooled us before."
- Then it is this lane's: strikes, guard, parry, hit answer, dodge, roll and dash clips for the hero, partner and human foes, in `fightLook.ts` and the marked hook
  in `movement/view.ts`; the spell-casting body pose too (one owner for the body's layer). magic-fx only needs the release frame and the hand.
- The hook must leave room for the waves' changes in `movement/index.ts`. Upper body over running legs where a player can move while striking.
- It ships on as a repair; film it for the owner first thing, today beside new.
- Damage, health and difficulty come out about the same unless flagged. New feel sits at 0; plain faults ship on.

Agreed with open-fire: it repairs `comboCounts`, the held heavy, slow-time on cast and the empty swing whoosh in `combat/index.ts`; the body clips are here.
Others own: clip registry, `CharacterAnimator` and mode trees (anim-wiring); `modes/AdventureMode.ts`, `adventure/host`, input, `magic/cast.ts` (open-fire); magic pictures,
`koBurst`, `reactFx`, `projectiles` (magic-fx); `lock`, `lockHud`, lock camera, spawns, horde modes (lock-swarm); `karate_mc_hit_react`, `bball_mc_dribble_idle` (motion-clips).

## Files

| file | why |
| --- | --- |
| `adventure/combat/fightLook.ts`, `fightBody.ts` (new) | which fight clip is on, and putting it on (whole body, or top half with a trunk twist) |
| `adventure/combat/strikeForms.ts` (new) | knob strikeForms; every cancel window written down |
| `anim/authored/fightMoves.ts` (new) | the clips; `settleOnFloor` lays the rolls and steps on the floor |
| `adventure/combat/dash.ts` | knob dodgeForms, `DODGE_FORMS` |
| `adventure/combat/index.ts` (shared) | marked lines: target note, kept press, strike forms, charge |
| `adventure/movement/view.ts`, `movement/index.ts`, `magic/index.ts` (shared) | the hook; one facing line; one line that notes the caster |
| `feel-panel/knobs.ts`, `knobs.test.ts`, `docs/FEEL-PANEL.md`, `docs/LANES.md` | four knobs, the lane row |
| `fightLook.test.ts`, `strikeForms.test.ts` (new) | not yet known to pass |

`bindMovementView` is also used by the coast, the hub, the battle royale and the sanctuary, so the repair reaches them too. None was looked at.

## Running the probes

`film.mts` and `clips.ts` use this checkout's `public/` when it has the models, else `PUBLIC=<app>`.

```
npx tsx scripts/probes/fight-moves/table.ts
npx tsx scripts/probes/fight-moves/clips.ts jab,karate_shoulder_roll           # CURVES=1; STICKS=<dir>, then: python3 scripts/probes/fight-moves/sticks.py <dir> <out.jpg> <clip...>
JOB=bundle SITE=<site> npx tsx scripts/probes/fight-moves/film.mts             # after every code change
JOB=prove SITE=<site> OUT=<out> FACES=yard,story SIDES='today={"combat.fightBodyV1":0};new={}' npx tsx scripts/probes/fight-moves/film.mts
JOB=film SITE=<site> OUT=<out> SIDES='today={"combat.fightBodyV1":0};new={};forms={"combat.dodgeFormsV1":1,"combat.strikeFormsV1":1,"combat.lockFeet":1}' npx tsx scripts/probes/fight-moves/film.mts
python3 scripts/probes/fight-moves/sheet.py <out> today,new,forms string heavies beside run guard rollLeft rollBack rollIn dash bolt jumpKick circle charge rollStrike
```

`JOB=film` and `sheet.py` have never been run.

## Traps

- A production bundle ignores `?at=camp`, so the yard starts far from any foe. The bundle is a development one now.
- `animator.setSpeed('jab')` does nothing when a capture (`karate_mc_jab`) plays: use the name of the group `play` returns.
- Only the movement system may write `facingYaw`, `pos`, `vel` (`host/ownership.test.ts`): the turn to the foe is a line in `movement/index.ts`.
- `buildPoseClip` measures from the hips' parent as the floor; `settleOnFloor` does the same.
- A test's stand-in animator returns null from `groupFor`, so the top-half layer shows nothing there: tests prove the choice, not the picture.
- Spins of whirl, typhoon and backspin come from the root turn, which is now the fight yaw.

## Open questions

- For the owner, after film: the three knobs above.
- For the coordinator: may the light attack out of a dodge be the 13-damage rising punch, where the shipped after-dash light is the 29-damage rush?
