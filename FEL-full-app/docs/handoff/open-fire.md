# Hand-off: lane/open-fire

## 2026-12-29, fourth round: both switches are ON, by the owner's answers

The owner, on question cards (written in `docs/OWNER-DECISIONS.md`): show moves "On everywhere"; the trainer "Keep this look, no name" and on "After the phone fix"; kicks "Yes, stick back + light".

- `world.showMoves` 0 -> **1** and `story.trainer` 0 -> **1** (knob rows, constants, FEEL-PANEL). `combat.stickStrikes` is left at 0: lane/fight-moves' `combat.stickStrikesV1` is the one that stays, and its
  switch-on belongs to that lane (the owner has said yes to this way of kicking).
- **For the join:** both values are 1 on purpose. "No switch changes value" does not undo them.

**Phones, against the right rows.** Software renderer, counts exact:

| | limit (draws / meshes) | with both on |
| --- | --- | --- |
| story hub beside the trainer, sideways, worst of 12 directions | 86 / 52, 48 MB | 72 / 44, 36 MB: **no fix was needed** |
| Venice, the row's own sweep, sideways | 67 / 65 | 66 / 49 |
| city, Soundcheck Row (its worst place), the row's own sweep | 76 / 56 | 73 / 44 (before the gear left the shadow map) |
| coast, 12 directions from two spots | 164 / 81 | 150 / 76 |

**Flag:** standing right beside the bag in Venice with the phone sideways, one direction of twelve reads 69 draws against 67 (65 with the switch at 0). The row is not measured there and holds; if it should hold
there too, one onlooker fewer on a phone gives one draw back.

Changed on the way: on a phone the gear is named `__...`, which keeps it out of the shadow map (the light rig's own rule); the mats have a painted dark under each foot. The scripted player raises the bond before it
picks a spell slot, because the bond now teaches into a free one.
Tests that changed because a switch did (none relaxed): `trainer.test.ts` says "ships on" and still proves 0; `playthrough.test.ts` expects the bond's first spell after the first fusion.
Probes: `screens.mts --cost` and `film.mts --cost` look all round, with and without.

---

## 2026-12-28/29, third round: the film again, with real gear and a real person (both switches were still 0)

**For the owner to look at:** `open-fire-film/show-city.jpg`, `show-venice.jpg`, `show-coast.jpg`, `trainer.jpg`. The real modes and the real story page. The three show sheets are from
the local join, so the strikes have lane/fight-moves' bodies; the plain orange bolt is today's (magic-fx's look has its own switch).

- **`world.showMoves`:** the blocky dummies are gone. A stitched bag on a weighted foot and two torso trainers, each on a mat; behind them a bench (solid, you can stand on it)
  with gloves, a towel, a bottle and a kit bag, under a steel frame with rings; and two people who stopped to watch, at least 4.5 m from every target. They are the crowd's own bodies, nothing can hit them, and a
  heavy hit gets a small cheer. Files: `host/{targetsView,trainingCorner,gearGeo}.ts`, the places in `host/targets.ts`.
- **`story.trainer`:** the capsule with a cap is now a person: the finished woman (docs/CAST-ONE.md) in navy, black and gold. They turn to you, look at you, and throw an open hand once when you
  take a lesson. `assumption:` the body and the colours; who they are is still the owner's question. The jersey says FEL 0, as any unnumbered one does.
- **Found and repaired on the way:** the trainer's ankles were pinched (0.068 m apart, the player's 0.168). The throw moved the legs, and the standing clip keys no leg, so nothing put them back; and
  it was thrown unseen at the start, when the bond taught its spell. Now the hips and legs are held through the throw, and only a lesson taken in the ring is answered. Measured before and after a throw: 0.168.

**Cost, measured on the software renderer (counts are exact, times are not):**

| | switch at 0 | at 1 |
| --- | --- | --- |
| city, upright phone, beside the bag | 39 draws | 41 (row 76) |
| Venice | 50 | 52 (row 67) |
| coast | 70 | 73 (row 164) |

**Corrected 2026-12-29:** this table's last row and the lines under it said the trainer takes the hub over its phone limit (39 meshes, limit 34). Wrong limit: 34 is the training yard's row (`adventure`). See
the next round above. The computer's file for this body is about 227 MB of pictures, so the phone's file is used everywhere (about 16 MB on a computer); at the game's distance they look alike.

New numbers to flag: `TRAINING_CORNERS`, `BENCH`, `FRAME`, `WATCH` (45 / 75 m, a cheer from 25 damage, 5 s apart), `TRAINER_BODY` (40 / 60 m, turns at 8 m, throw 0.8 s). `LEAN` and the targets' places are as they were.
Tests: 6 new in `targets.test.ts`, 1 in `trainerView.test.ts`.
**A guard's list was added to (flag):** `lib/babylon/core/playerBody.test.ts` lets only named files spell a finished body's file. `6216758fd` was red on it (1 of 36,509). The trainer is not a player, as the
Studio's cast is not, so `story/trainerView.ts` is on the list now, and held to one spawn, as an opponent, with no player's look. Every headless suite passed here after it: 237, and 11 need a database.
Not checked: a real phone, frame time, sound of the cheer.

---

## 2026-12-28, second session (own computer): the table is run, both sides; three proposals behind switches at 0

Newest code: `8636623a7`. No PR, no main, no deploy, no dependency, no schema, no workflow.

### Checks

- GitHub: **`1366f019` green** (type check, lint, unit tests, headless suites, build), `9d6a191a` and `24814f0b` too. `086ae87a` and `d3dd136e` were red; repaired since.
- finish-release is not merged here yet. How each clash with the other Adventure lanes was settled in a local join: **"The join: every clash"** below.
- Here: type check and lint clean; `lib/babylon/adventure/{host,audio,combat,partner,br,magic,movement}`, `story/trainer`, `lib/input`, `lib/feel-panel`, `tests/fel-quality-phase1`, Venice and coast:
  green. 26 of 26 headless suites that read a touched file: green. The whole unit suite, started on `147a457c`: 36,426 passed, 2 failed, 72 skipped.
  The two are in files edited while it ran (new tests against modules already loaded: `targets.test.ts`, `fireAll.test.ts`); both files are green on the current code. It has not been run whole again.
- Not run here: the other headless suites and the production build (GitHub runs both).

### What a player notices (ships on)

- Every move answers, or says in a few plain words why not. New since the first pass: vanishing (guard + dash) says "Not enough stamina" or
  "Not ready yet"; the FUSE / RIDE button says "Your partner is too far to ride" when that is the reason; Alley-Oop says "Grow your bond for
  this" (it said "You need to be fused", which was wrong).
- Guard, sprint, the air dash, climbing, sinking, the flight burst, cruise and the partner's order are heard. They were silent.
- On a phone held upright the note no longer lies on HEAVY and LIGHT (seen in the first picture of it, moved, measured: on no button).
- The move list tells the truth about the wall run: jump at the wall, then jump again. (It said one press. No feel was changed.)

### The table: every move x place x state x device, the SAME scripted player on both codes

"Before" is finish-release 40b994c0b. The seven fighting places (yard, hub new and after, World 1 twice, World 2, battle royale); pad, keys and touch added up.

| | before | after |
| --- | --- | --- |
| a press did nothing | 145 | 0 |
| refused without a word | 1743 | 0 |
| no button for it on that device | 46 | 0 |
| no sound | 1254 | 21, all the air dash, sounded since |
| no body clip (pad) | 799 | 865: lane/fight-moves' work, not merged here (more moves answer now, so more rows) |
| no effect (pad) | 581 | 581: lane/magic-fx's work |

Before, worst first: slow-time from its slot (60 cases), special with no lock (42), the held spells on touch (43), next foe on the keyboard (46 with no key).
Run it: `bash scripts/probes/open-fire/before-after.sh <dir outside the repository>` (about 7 minutes on 4 cores; one job per place).

Proven in the running mode, not only read: everything in "Done" of the first pass below, by the table and by `host/fireAll.test.ts` / `openFire.test.ts`.
**Faults that were the scripted player's, not the game's:** the drive bar needs `combat.bars` on as well as `combat.energy`; a descent was read before the
take-off's rise was over; saves after Chapter 1 had bond 0 (the first fusion leaves 13); an untaught spell was tried on another spell's slot.

Three states are left out on purpose, each with its reason in `host/fireAll.ts`: dash attack while locked (the dash is a roll there and a press in it is
dropped: fight-moves' `combat.strikeFormsV1`), the air string at a full run (you run past the foe), the special with foes on every side ("back" is toward another one).

### Three proposals, each at 0 (0 = exactly as before)

1. **`world.showMoves`** (the coordinator's answer 1): in Venice, the city and on the coast strikes, guard and spells play, and a punching bag and two
   dummies near where you arrive take real hits and lean. Nobody else can be hit. Nothing is earned: no XP, no special, no bond. Partners leave them alone.
   Film: `open-fire-film/show-*.jpg`, the real modes, with lane/fight-moves merged LOCALLY so the strikes have bodies. In the film: jab 6, cross 5, launcher 38, heavy 30, bolt 20.
   Fixed on the way: the coast lent the player no spells, so CAST would have refused there; the partner beat the bag by itself; the city's first bag stood inside the bike
   stand's lit board, which no solids list knows (`scripts/probes/open-fire/clear-ground.mts` measures what is drawn round each target).
2. **`story.trainer`** (answer 2): a trainer on the hub's plaza. One press of the PARTNER button, one spell; more lessons after each chapter; with nothing new to teach the press
   puts another known spell in the picked slot (14 spells, 4 slots, and no screen to change them existed). The bond teaches Give and Go at tier 1 and Alley-Oop at
   tier 2: the owner's rule of 2026-12-25, which nothing had built. No name and no lines. The picture is newer than this line: see the third round. `trainer.test.ts` learns and slots all 14. Film: `open-fire-film/trainer.jpg`.
3. **`combat.stickStrikes`** (answer 3): the eight strikes nobody could throw. Table below.

### For lane/fight-moves: the strike table (you own the book; say so here if you want it otherwise)

L = light, H = heavy, small b = stick pulled away from the foe. Player's strings only (`combat/stickStrikes.ts`, one marked line in `strings.ts`).

| presses | strike | | presses | strike |
| --- | --- | --- | --- | --- |
| Lb | backSpin | | H, Lb, H | spinElbow |
| L, Lb | kick | | Lb, L, H or Lb, Lb, H | typhoon |
| Lb, Lb | roundhouse | | L, Hb | uppercutLink |
| L, L, Lb or Lb, Lb, Lb | whirl | | Lb at a launched foe | airHook |

Unchanged: Hb first = the special, Hb third = the sweep, everything with no stick. Changed at 1: Lb was a jab, a cross or a sweep.
Best damage rate of any three presses 137 a second at 0 and at 1; best damage per stamina 2.03 -> 2.27 (+11 %, flagged).
Your `formMove` (run, after-dodge) runs after the book's answer, so it still wins on an opener.

### The join: every clash, how it was settled, and what only broke together

A local join (not pushed; the coordinator makes the real one) of lock-swarm 0dffcb3e, open-fire 1366f019, magic-fx 3afb182e, travel 3da11a46 and world-change a3338184 onto
`lane/join-13` 908ec910, in that order. Whole unit suite 38,614 passed; the headless suites green; the table 0 dead presses, 0 silent refusals. Several lanes have moved since, so
line places may differ. No switch changed value. Paths are under `lib/babylon/adventure/` unless they say more.

**Two lanes, two behaviours: one had to go**

| File | One side | The other | Chosen, and why |
| --- | --- | --- | --- |
| `combat/{index,strings}.ts`, `combat/stickStrikes.ts` | fight-moves `combat.stickStrikesV1` | open-fire `combat.stickStrikes` | fight-moves: it owns the book, and its table works with no lock. Drop my file, its row in `knobs.ts` and `FEEL-PANEL.md`, and its tests in `strikeReach.test.ts`. `host/moveSheet.ts` and `host/fireAll.ts` then read `STICK_STRIKES` |
| `movement/{view,lockFeet}.ts`, `combat/fightLook.ts` | fight-moves: legs under a locked trunk | lock-swarm: its own clip choice and hip turn | fight-moves' legs; lock-swarm keeps only `lockedPace` (both notes ask for it). One switch: `fightLook`'s `lockFeetOn` calls `swarmTuning`'s, or the row `combat.lockFeet` drives only half |
| `host/{keys,inputMap}.ts`, `modes/AdventureMode.ts` (twice), `modes/AdventureBRMode.ts` | open-fire `bindAdventureKeys` | lock-swarm's inline listener with `lockKey` (U / O) | one helper with a third argument that is asked first: `bindAdventureKeys((e) => ctx.input.emit(e), undefined, (ev) => lockKey(mapper, ev))`. It must remember the keys `first` took and send their key-up on blur, or a lost window leaves O held. `KEY_LOOK` 0.85 -> 0.6: past 0.7 Z / X pass the lock too (flag) |
| `modes/VeniceHubMode.ts`, `lib/adventure/travel/travelKey.ts` | open-fire `host/keys.ts` | travel's `bindTravelKey` | `keys.ts`, as travel's notes ask, bound when either is on: `if (S.travel \|\| S.show)`. Two listeners would press the d-pad twice |
| `magic/castLook.ts` | magic-fx's stand-in table | fight-moves `SPELL_POSE` | `SPELL_POSE[spell.shape]` for clip and hand; the release stays `spell.castSec`. The stand-in was written to be dropped |
| `components/adventure/travel-deck.tsx`, `showMovesFilter` in `VeniceHubMode.ts` | open-fire: touch X / Y are strikes | travel: X / Y are BOARD and DOWN | `world.showMoves` and `travel.flow` both on: on foot the strikes (the board is on the d-pad); flying, riding or beside the plane, travel's. No strike from a ride or the plane: `atSpot` also takes `rideUi...ride !== 'none'` and `S.ext?.plane?.flown` |
| `modes/CoastZoneMode.ts` | open-fire lends the story's spells | world-change lends its four | both on: world-change's win, because its buttons name them |

**Both sides stay; only the order matters**

- `combat/index.ts`: `dispose()` needs both lanes' clears; on a boss's arrival pass 17's `winFoeOf` first, then lock-swarm's `leaveRoom` / `room.push`.
- `story/session.ts`: Chapter 3, the side stories and the trainer are separate fields; keep all three.
- `VeniceHubMode.ts`, `CoastZoneMode.ts`: ONE `new AdventureHost` with `world: showGround(world.source, place)`, the lent `loadout`, `solidAir`, `flow` and `rideTopOf`; `mountTraverse(host, world)` after it.
  In the input: the waves' and world-change's own reads first, then `showMovesFilter(out, walkOnly | zoneMoveOnly, ...)`, which calls the place's filter itself (delete the bare call), then travel's.
- `lib/adventure/coast/zoneWorld.ts`: travel's `edge` and world-change's `clear` are both needed.
- `movement/index.ts`: `setTraverse` (the waves) after `setCarrier` (the plane).
- `lib/feel-panel/knobs.ts`, `FEEL-PANEL.md`: every lane's rows above "Quality Phases 8, 9, 10".

**What only broke once they ran together**

1. `combat/winConditions.test.ts`, three fight fingerprints. Undone one at a time until the old numbers came back exactly: fight-moves' roll push (7.4 flat -> 8.8 to 3.6), its kept press during a dodge
   and `combat.faceFoeV1`; lock-swarm's `roomPass`. Real changes to today's fight with no switch at 0: recorded again with that proof, and **the owner should know**. The first three are red without lock-swarm too.
2. `scripts/city-budget-tests.ts`, two text checks: travel wrote `life.setOn(!inPark(p.x, p.z) && !aloft())`, and the same for `two`. "Off in Venice's park" still holds; the pattern now allows `( && !aloft\(\))?`.
3. `lib/design/token-ratchet.test.ts`: `travel-deck.tsx` repeats two hex colours. Export `SLOT_COLOR` from `lib/babylon/ui/modeVerbs.ts` and read it there; do not raise the cap.
4. The scripted player saw no body for the strikes: fight-moves starts its clips through `FightLook`, not the animator call the rig watched. `host/fireKit.ts` reads `FightLook` too; moves with body, effect and sound
   on a pad went from 482 to 1,077.
5. Training targets beside travel's kickers and racks: none stood on a run, and `host/targets.test.ts` should hold that for the joined layout.
6. `courtPhoneSet.test.ts` was red on join-12 until f1c08aef; not ours.

Not run on the join: a browser, a phone or a pad, frame time; on a sideways phone the coast's magic bar and travel's hint line ask for the same strip of the screen.

### Numbers to flag (all new, none was tuned before)

`VERB_CUES` volumes 0.12 to 0.3 and `CLIMB_MPS` 4 (storySfx); target body 0.38 m x 1.8 m, `LEAN` (targetsView); `TRAINER_AT`, reach 2.4 m, the order and chapter of each
lesson, bond tiers 1 and 2 for the partner spells; the strike table.

### Tests

New: `targets.test.ts` (9), `trainer.test.ts` (4), two in `strikeReach.test.ts`. Changed, and why: `openFire.test.ts` turns `combat.bars` on with `combat.energy` (the bar needs both; the
old test could never have passed); `fireAll.test.ts` plays each case once and reads it twice. No assertion was relaxed. `lib/input/noRawIndices.test.ts` was red since the first pass
because the scripted player wrote pad button numbers itself: it now uses `lib/input/fakePad.ts`, the guard is untouched.

### Z and X (lane/lock-swarm)

Both lanes gave these keys a job. Kept here, as the coordinator decided: they are the right stick (`host/keys.ts` `bindAdventureKeys`), which turns the view and, with a lock on,
flicks to the next foe. lock-swarm: please drop `lockKey` and its listeners when merging.

### Not checked

- On a real phone, or with a real pad. Phone frame time with the targets (two draws a place) and the trainer (one draw) is not measured.
- Strikes from the knobs above on the body in the story: they wait for fight-moves' clips.
- After a pause and a gate, scrolls and loot in the royale, changing rails: still not in the table.
- `lane/land-waves` (skills, traverse: climb, vault, charged jump, board) has not landed; its moves are not in the table.

### Questions only the owner can answer

1. Do you want `world.showMoves` on, after the film?
2. Who is the trainer: a name, a look, a line? (Today: a plain figure with a cap and a clipboard, called "PARTNER button: learn Hands Up".)
3. Is light + stick back = kick right for your hands, after a try?

### Next, in order

1. Merge finish-release when land-waves lands and add its moves to `FIRE_MOVES`.
2. The gaps under "Not checked", loot and pause first.
3. Phone frame time of the two pictures, before either switch is recommended.

---

# First session (2026-12-28), as it was handed over

Subject, the owner's words: "Making sure we can fire everything in the open world."
`assumption:` (the coordinator's reading) every attack, combo, heavy, charge, special, finisher, ultimate, spell, projectile, weapon, dodge,
parry, dash, jump, flight, partner move and item can really be triggered everywhere in the open world (the story's worlds, the yard, battle
royale, the Venice city, the coast), on pad, keyboard and touch, and answers with movement, effect, sound and result.

Branch `lane/open-fire`, cut from `lane/finish-release` 40b994c0b. No PR, no main, no deploy, no dependency, no schema. Port 4003.

## State in one paragraph

The scripted player, the repairs, the move list, the guard tests and the city proposal are written and pushed. **The full table has not been
run, neither before nor after the repairs, and none of the new tests has been seen to pass.** Only small direct runs of the table on the old
code exist (below). Type-check and lint passed on 0e006bac6; its unit tests were still running at the hand-off. ce3bc7124 (the special, the
royale's slot, rails, the strike list) had no result yet. Start by reading CI.

## CI

- **42fd90474 failed at type-check** (lint, unit tests, suites and build were skipped). Two errors, both mine: `host/fireAll.ts` used
  `viaDrive` in the move table above its declaration (TS2448/TS2454; it would also have thrown when loaded), and `partner/index.ts` used
  `fusionTierFor` without importing it (TS2304). 72951ffa9 imported it from `./fusion`, which does not export it (TS2459, red again);
  0e006bac6 takes it from `../contracts`: type-check and lint green.
- Read it with `gh api repos/{owner}/{repo}/commits/{sha}/check-runs` (job "check") and `actions/jobs/{id}/logs`.

## What was measured (old code, yard, pad, small direct runs)

| Move, standing unless said | Old code |
|---|---|
| Special (stick back + heavy), no lock, meter 0.6 | nothing: the press came out as the rush. With a lock it fired |
| Slow-time from its slot (CAST), standing and in the air | nothing |
| Any strike with a foe in reach, rush, homing jump, homing dash | fire |
| Homing jump and double-tap homing dash, six states each | fire in all 12; no effect in all 12 |
| Jump, dash, air dash, dodge roll | fire; no effect |
| Guard, sprint | fire; no body, no effect, no sound |
| Parry, block, substitution | fire; no body, no effect |
| All 13 spells other than slow-time | fire with effect and sound; no body |
| Partner command, helping the partner up | fire; no body, no effect, no sound |
| Fuse | fires; no body, no effect. Ride: no effect |
| Finisher, ultimate | fire; no body |
| Battle royale, standing: strikes, dashes, spells tried | fire; no sound on any (the rig mutes it on the old code, because the old mode mounted no sound) |
| `partner.burst` in the royale | nothing in the first run; not looked into (the rig has changed since) |

Eight of the 21 strikes in the string book have no button sequence at all (enumerated over every string up to three presses, every stick
direction, every situation; `host/strikeReach.test.ts`): airHook, backSpin, kick, roundhouse, spinElbow, typhoon, uppercutLink, whirl. The
Adventure's hand has light and heavy; the book's kick button is never pressed.

No body for the Adventure's actions is **fight-moves' work** (coordinator: mark it, do not fix it). Effects are magic-fx's.

Found by reading only, still to be proven by the table: the drive bar never filled; the ultimate's hold read as 0 s; the combo count was
never written; touch could not hold CAST; FUSE was refused in silence before the end of Chapter 1, and with a full bond bar neither rode nor
fused; an empty swing was silent; a stick held through a cutscene was lost; the keyboard had no camera turn or lock switch; the coast named
key 2 and nothing listened. In the air B is both the air dash and the combat dash (stamina is charged); in flight L1 is descend, so there is
no guard. In the story only the partner's bolt and slow-time are ever learned: the other spells cannot be reached there.

## Done (ships on, each with a test in `host/openFire.test.ts` or `host/fireAll.test.ts`; none seen green yet)

1. Special with no lock (`awayFrom` in `combat/index.ts`): only with the meter for it, on an opener, with a foe in the special's reach.
2. Slow-time from its slot by holding CAST; touch CAST is a hold, so it fires when the thumb arrives and no longer on lift.
3. Fuse, cast and partner refusals say why for 2 s (`host/moveNotes.ts`, `MoveNote.tsx`); a full bond bar rides while the fuse is shut.
4. Royale: sound on, the same notes, and a spell slot picked during the drop is the slot CAST uses (`br/match.ts` dropInput).
5. Drive bar gains, the ultimate's hold, the combo count (the drive bar itself stays behind its switch, 0).
6. Keys: 1-4 the d-pad, Z / X the right stick; losing the window lets go. The stick survives a cutscene. An empty swing is heard.
7. The move list per device (`host/moveSheet.ts`, `MoveList.tsx`), tied to the scripted player by a test. It replaces `CONTROLS_SHEET`.

Behind a knob at 0: `world.showMoves`. The city, Venice and the coast throw every fight press away on purpose. At 1, strikes, guard and
spells play there for show: nobody is hostile, no lock, slow-time, partner or fuse, and a walk-up spot keeps its buttons. There are no
training targets in the city or on the coast, so "the open areas and training targets take real hits" is not built.

Numbers to flag: note 2 s (new); Z / X turn at 0.85 of the stick (new); touch CAST tap -> hold. No tuned feel number was changed.
Test changed: `host/touchRadial.test.ts` (CAST is now a hold; the old assertion described the fault).

## Next, in order

1. Read CI for the newest sha; fix until green.
2. `npm`-free: with node_modules present, run `bash scripts/probes/open-fire/before-after.sh <dir outside the repository>`. It gives the
   counts and rows for both sides. Check yard + pad against the table above first. Put the counts, worst first, in the report.
3. Repair what the table shows as "nothing", "shut, silent" or "no button". Look at `partner.burst` in the royale first.
4. Not covered yet: after a gate and a pause, scrolls and loot in the royale, changing rails, the coast and the city with the knob at 1.
5. When `lane/land-waves` lands: merge finish-release and add its moves (skills, traverse: climb, vault, charged jump, board) with their
   switches on.
6. One film job on port 4003 (move list on three devices, a note, the royale), after the headless proof. Nothing has been looked at on screen.
7. Tell fight-moves about the eight strikes with no way in (not sent yet).

## Merges to expect (checked with merge-tree on ce3bc7124's content)

- fight-moves, magic-fx, anim-wiring: clean.
- lock-swarm: `combat/index.ts` (dispose line: keep both sides' clears), `host/inputMap.ts` (drop `CONTROLS_SHEET`; the sheet lives in
  moveSheet) and `AdventureMode.ts`. Both lanes gave Z / X a job: theirs switches the lock through the mapper only, mine is the right stick,
  which switches the lock and also turns the view. Keep one. Proposal: `bindAdventureKeys`, and drop `lockKey` with its listeners.
- land-waves: `combat/index.ts` (keep the hit and drive listeners and its win record), `VeniceHubMode.ts` and `play/coast/stage.tsx`
  (keep both sides; `showMovesFilter` calls `walkOnly` itself).

## Files, and why

- Mine, new: `lib/babylon/adventure/host/{fireKit,fireAll,keys,moveNotes,moveSheet,showMoves,showMovesOn}.ts`, the tests beside them,
  `audio/playStory.ts`, `components/adventure/{MoveList,MoveNote}.tsx`, `scripts/probes/open-fire/`.
- Edited, marked `lane/open-fire`: `combat/{index,tiers}.ts`, `magic/{cast,index}.ts`, `movement/{index,riding}.ts`, `partner/index.ts`,
  `br/{bond,match}.ts`, `story/input.ts`, `audio/storySfx.ts`, `contracts.ts` (optional `attackHeavyHeld`), `host/{AdventureHost,inputMap,
  touchRadial}.ts`, the Adventure, royale, coast and Venice modes and their stages, `lib/feel-panel/knobs.ts` (one row), docs.
- Not mine: body clips and strikes (fight-moves), effects (magic-fx), lock, camera and swarm (lock-swarm).

## Probes

- `npx tsx scripts/probes/open-fire/table.ts [--places=yard,royale] [--devices=pad] [--states=standing] [--moves=text] [--rows] [--sim]`
  (`--sim`: no scene, so no body or effect verdicts). `table.mts` did not run: tsx could not see the exports of a .ts file from it.
- `before.patch` is the same scripted player fitted to 40b994c0b; `before-after.sh` applies it in a worktree of its own.

## Traps

- An OffscreenCanvas stand-in is needed under node, or every effect throws (it is in `fireKit.ts`).
- Without `partnerAway()` the partner's own blows read as the press's answer. In the "air" state the first foe stands at 1.6 m, so a homing
  dash arrives at once and looks like nothing (`foesBack`).
- `AdventureRadial`'s two-thumb guard is held behind the drive switch by a test: left alone.

## Questions open for the owner (answered by the coordinator, see above)

1. Moves for show in the city, Venice and on the coast (`world.showMoves`, at 0)?
2. The story never teaches most spells. Should a chapter teach them, or a trainer?
3. A third strike button (or a stick variant) for the kicks?
