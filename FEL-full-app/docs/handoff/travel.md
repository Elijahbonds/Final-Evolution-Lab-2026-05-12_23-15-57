# Hand-off: lane/travel

## 2026-12-28, first piece: the four hand-over faults are repaired (on, no knob)
**What a player notices.** In the city, Venice, on the coast and in the Sanctuary: a ramp now throws you, on foot and on the board. The
board stays under you over kerbs, slopes, ramps and jumps. A fast landing runs out for about a second instead of stopping dead. A
jump at a building stays on the street; at a slant you slide along the wall, also when flying. (The city has no ramp yet: that is next.)

| Fault | Before | Now |
|---|---|---|
| Off a 2.4 m ramp, up speed | 0.00 m/s | 2.39 at a run, 2.75 on the board |
| Landing at 40 m/s, one tick later | 22.0 | 39.7, and 22 after about a second |
| Jump at a 12 m wall | on the roof, 10.48 m up in a tick | on the street |
| The board on a slope | thrown off | 13 m/s |

**Feel numbers added, to flag** (`movement/params.ts`, `ground.ts`): `runOutDecel` 18 m/s² (new, above the 22 m/s cap only), `lipShare` 0.92
and `lipMinRise` 1.6 m/s (the board mode's own lip rule), a lip counts from a 0.15 m drop. Ramp lift and run-out hold everywhere the
movement runs, story and royale too, the same for everybody. No older number was changed.
**The board and flat ground.** The decision of 2026-12-08 said the board rides "on flat ground". That clause is what threw it off;
it is gone on the coordinator's order. The owner may overrule.
**The story and the royale keep the old air** (`solidAir` is asked for by the open places only). Chapter 1's chasm leans on it: a player
who falls short of the far side is put up on the deck from as deep as 24 m under it. With solid walls the scripted player who
resumes at `b04-arrival` never gets across. *Recommended:* give that deck a ledge catch, then turn solid walls on there too.
**Tests.** New: `movement/handover.test.ts` (6 of 10 fail on the old code), `lib/adventure/travel/solidPlaces.test.ts` (no place in the city,
Venice or the coast can be entered and not left). Changed: `cityLifeTwo.test.ts`, the line that said the board steps off on a
slope: it described the fault. **For whoever lands the waves:** their "today, measured" tests build a host without `solidAir`, so they stay true.
**Not checked:** no film and no device yet for this piece.


## 2026-12-28 19:15Z, survey
**State:** survey done, plan drafted in `docs/TRAVEL-PLAN.md`, a measuring probe added. **No game code changed**, so a player notices
nothing yet. Slice 1 is not started.

## Findings, measured
Run `npx tsx scripts/probes/travel/handover-faults.ts` (no browser, seconds). On the shipped movement at `40b994c0b`:
- Off a 2.4 m ramp: 0.00 m/s of lift, at a run (8.6 m/s at the lip) and with the board's top speed (10.0 at the lip).
- Landing at 32 or 40 m/s: 22.0 m/s one tick after touchdown. At 18: no loss.
- Jumping at a 12 m wall: on the roof, 10.48 m up in one tick.
- The board is `'off'` on any ground that is not flat.
Everything else in the plan's tables was read, not run, and is marked so.

## Next, in order
1. Merge `origin/lane/finish-release`. Check whether the waves (`lane/quality-waves-3-7`, via `lane/land-waves`) are in: they bring
   `MovementSystem.setTraverse` and `clampAir`. If they are, compose with them; if not, shape your hook like
   `TraverseHook { pre(a, b, inp, w, env, dt, groundTop): boolean; air(a, b, env): void }` and mark the lines `// lane/travel:`.
2. Read `docs/` on `lane/world-change` and `lane/homes-cities`; settle the three seams in section 3 of the plan.
3. Slice 1 in new files under `lib/adventure/travel/`, tested with `movement/testkit.ts` (`fakeWorld`, `makeActor`, `Runner`).
   Turn the probe's four faults into tests that fail with the knob at 0 behaviour and pass at 1; also test that 0 equals today tick for tick.
4. Then slices 2 to 10, each behind its knob at 0, each with a film.

## Decisions carried from the coordinator
- Free in the open zones, story chapters keep their rules (an assumption, to be confirmed by the owner).
- Reuse the skateboard, plane and kart feel cores; no new physics. The own ship and planets stay for Chapter 3.
- Benchmark titles never go into code, text, commits or docs. New tables, dependencies, prices and policy text wait for the owner.
- Magic never damages a home or anything a player placed; strips, ramps, docks and roads are building templates; one place-and-save format.
- Lanes: `world-change` owns how the world answers to magic; `homes-cities` owns plots, homes, buildings and the build tool.
- Broken things ship repaired and on; changes of feel go behind a knob at 0 until the owner has seen a film.

## Traps
- `lib/board` physics has its own analytic ground and a 15.5 m fence: reuse its numbers and lip rule, not the class.
- `FlightModel.ts` is the stall simulation. The plane to reuse is `ArcadeFlight.ts`. It holds 14 m/s at least, so rolling and landing are new.
- `movement/` has a purity test; keep the plane adapter outside it.
- `applyWarp` zeroes speed: never use a warp for a hand-over.
- `walkOnly` (VeniceHubMode, CityMode) and `zoneMoveOnly` (CoastZoneMode) clear the presses flight needs; lane/open-fire edits the same place.
- The city uses `emptyAdventureSave(0)`: no partner until that changes.
- Phone budget rows for the city have no room (76 of 76 draws, 56 of 56 meshes).
- Knob rows: the `lane/fel-quality-phase1` rows stay last in their groups; add a section to `docs/FEEL-PANEL.md`; run
  `npx vitest run tests/fel-quality-phase1 lib/feel-panel`.
- Many tests read source text: grep the tests for a file's name before you push a change to it.
- Probes that import the app's `.ts` must be `.ts` themselves, not `.mts` (named exports fail to load).
- This branch may track `lane/finish-release`: push with `git push origin lane/travel:lane/travel`.

## Files added
`docs/TRAVEL-PLAN.md`, `docs/handoff/travel.md`, `scripts/probes/travel/handover-faults.ts`. No existing file changed.

## Not checked
tsc and the suites were not run here (GitHub runs them on the push). No film, no page, no device. The phone ceilings are arithmetic.

## Questions open
The three in section 6 of the plan: solo flight free from the start, cars in the city, the party server redeploy.
