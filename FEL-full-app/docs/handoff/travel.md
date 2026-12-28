# Hand-off: lane/travel (2026-12-28 19:15Z)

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
