# homes-cities: hand-off (2026-12-28, 19:40Z or so)

**State: survey and plan only. No game code, no knob, nothing a player notices.** CI not read. Read `docs/HOMES-CITIES-PLAN.md` first.

## Job
The owner's words: `docs/OWNER-DECISIONS.md`, "owner 2026-12-28 (chat)". Three parts: your home (plot, template or piece by piece, furniture
that does things); the city's enterable buildings from templates; one build tool for phone and pad, with the same templates in Nexus.
Rules from the coordinator: `travel` owns moving across the world; `world-change` owns how the world answers to magic; this lane owns plots,
homes, buildings, furniture, the build tool and enterable buildings. Shared files get short marked edits. A home and anything a player placed is
never damaged by magic. Roads, strips, ramps and docks are templates travel can use. One place-and-save format for all three.
Never name the benchmark titles anywhere. Questions to the owner: three at most, each with a recommendation.

## Findings, with numbers
| Finding | Number | Source |
|---|---|---|
| City phone row has no room at its worst place | 76 draws / 56 meshes measured, budget the same | `lib/babylon/config/mobileBudget.json` |
| Stormside has room | 45 / 24 upright, 45 / 27 sideways | OWNER-DECISIONS, FEEL-PANEL "city-finish" (test machine, not a real phone) |
| Free lots with no walk-up ring | Stormside pieces (7,11), (7,12), (8,12) and others | the probe below |
| A finished room costs little | 362 to 502 triangles of 6,000 | the probe below |
| `sts.home` "Your Place" is named and not built | dark arch at (336, 195) | the probe below |
| A home can be saved to the account without a new table | `StudioProjectSave`, ages 13+, 1 MiB | `cloudSave.ts`; behind `STUDIO_CLOUD_SAVE_ENABLED` |
| No friends list found; visits = party | `city.presence` 0 | `cityPresence.ts` |
| No furniture or house models in the repo | 0 | git file list of `public/models` |

## Done, half done, next
- Done: the survey, the plan, the owner's words, one probe.
- Half done: plan section 12 lists what was not read or decided.
- Next: (1) finish section 12 and agree the seams with `lane/travel` and `lane/world-change` (read their plans once pushed); (2) slice 1,
  `lib/homes/`, headless; (3) slice 2, the starter house standing in Stormside behind `homes.on` 0.

## Files touched
`docs/OWNER-DECISIONS.md` (one section appended, for all three lanes), `docs/HOMES-CITIES-PLAN.md`, this file,
`scripts/probes/homes-cities/stormside-lots.ts`.

## Run the probe
In `FEL-full-app`: `npx tsx scripts/probes/homes-cities/stormside-lots.ts` (seconds, no browser).

## Traps
- `lib/nav/modules.test.ts` fails a module in `lib/` that nothing imports. Slice 1 needs a real user: the smallest is Nexus's `doc.ts`
  reading `builds?` through the new sanitiser. Otherwise a named, dated line in `NOT_IMPORTED`, as `lib/sanctuary/exhibition.ts` has.
- Dark arches vanish when their place is built: `sts.home` needs a real door or its arch stays.
- Everything solid is a box along the axes: quarter turns only.
- `mountRooms` hides the city and puts the room at (1152, 600); the saved position is the door's way back, never the room.
- Room doors are joined in `lib/babylon/modes/CityMode.ts` near line 260; door cards in `app/play/city/stage.tsx` near line 357.
- The far city mesh is near its triangle cap (sports and edges have their own near meshes for that reason).
- `lane/quality-waves-3-7` changes `roomView.ts` and adds the dressing kits: merge finish-release before editing those files.

## Not checked
Nothing was run on a phone or in a browser. No tests were run: only documents and a probe were added. The phone numbers are quoted from docs.

## Open for the owner
The three questions in plan section 11.
