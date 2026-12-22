# The console pass: characters, motion, gameplay, cars and the open world (plan, 2026-12-21)

**Owner, 2026-12-21 (verbatim):** "Plan out a 10 phase pass to upgrade my models and gameplay to be console grade. My character models
need to beat 2k and jump force. Animations and gameplay need huge upgrades, should feel real open world ish. Also there needs to be a
cars pass, interior/exterior, movement, ownership, upgrades, etc."

**Status: QUEUED, not started.** The owner put it in the next passes the same day, and approved driving and the finger bones
(`docs/OWNER-DECISIONS.md`, "owner 2026-12-21"). Lane `lane/console-plan` wrote this file; it changed no code, asset, knob or tuned number.

**When it starts.** `assumption:` "add this into the next passes" means it takes the next free lanes after the work in flight (the launch
sweep, PLAN-FINISH phase 7, and the models pass). **It never holds the launch**: nothing here is a launch-checklist row.

**How to read the numbers.** Targets marked `[P]` are this plan's proposals, and the owner can move any of them. The others come from
the file named beside them. The audit scores are dated: hoops on 2026-11-12, combat and racing on 2026-09-22/23. Much has shipped since,
so phase 1 re-scores before anyone builds.

---

## The target

- **Beat** Jump Force on bodies, faces and motion, and beat 2K on dunk identity: the owner is a professional dunker, and his own captured
  motion is the asset.
- **Match** 2K at the gameplay camera on desktop and TV: body quality, planted feet, hand on ball, readable shot skill.
- **Concede** pore-level close-ups and animation volume. FEL's bodies have about 314 clips.
- The reference games are quality bars only. No name, art, UI, map, car, badge or likeness of theirs is copied.

| Reference | Used for | Phases |
|---|---|---|
| NBA 2K (locked) | 1v1, 3v3, bodies | 2-5 |
| NBA Live 08 (locked) | Dunk Contest, Dunk Duel | 4, 8 |
| Naruto Storm, Soul Calibur (locked) | the fight modes | 5 |
| Jump Force (**new**, the owner named it) | the minimum for bodies and faces | 3-5 |
| Skate 3, SSX (locked) | the board modes | 2-4 |
| Mario Kart, Diddy Kong Racing (locked) | kart and planes, which stay arcade | 6 |
| Kingdom Hearts, Legends Arceus, DBZ Kakarot (locked) | the world | 9 |
| Forza Horizon (**proposed**, call 5) | cars: handling, garage, events | 6-8 |

---

## How it fits the passes already running

- **The models pass** (`docs/MODELS-PASS-AUDIT.md`) owns every creature, foe and boss, Kaelor's line, the kit hair fault (F11), the phone
  LOD chain (its phase 6) and the crowds (its phase 7). This plan **uses** those results and does not rebuild them.
- **The art pass** (`docs/PLAN-ART-10PHASE.md`, phases 3 and 4) and `docs/ART-BRIEF-CONSOLE-GRADE.md` §1 define the console body. Phase 3
  here is where those files land.
- **The Physics Arena stays frozen.**
- **Capacity:** at most 3 build lanes across all passes. This plan uses two.

| Step | Lane A: characters and play | Lane B: cars and world |
|---|---|---|
| 1 | Phase 1 (both lanes) | Phase 1 (both lanes) |
| 2 | Phase 2, the rig | Phase 6, driving feel |
| 3 | Phase 3, bodies and faces | Phase 7, cars inside and out |
| 4 | Phase 4, captured motion | Phase 8, the garage |
| 5 | Phase 5, gameplay depth | Phase 9, the open world |
| 6 | Phase 10 (both lanes) | Phase 10 (both lanes) |

Cross-links: phase 7's hands on the wheel need phase 2, and phase 9 needs phase 1's room in the `city` row.

**Every phase ships** behind a new knob whose 0 restores today exactly, with a same-frame A/B, the full gate, its phone rows re-measured
upright and sideways, and before/after pictures. No phone row is raised without the owner.

---

## Phase 1 — Set the bar and make room

**Build**
- Lock 12 comparison shots `[P]`: face close-up, run, gather, dunk peak, contact, landing, hit reaction, celebration, crowd, court, car,
  street. The car shot starts as the parked sedan. Every later phase re-shoots them.
- Re-run the hoops audits (`HOOPS-AAA-GAP-PLAY.md`, `HOOPS-AAA-GAP-SHOW.md`) and the combat baseline (`SPEC-COMBAT-DECODE.md`) on today's
  build.
- Confirm the models pass has landed F11 and the phone LODs. If not, wait for it; do not fork it.
- Free at least 15 draws in the `city` row `[P]`. It is 76 of 76, so there is no room for one car.
- Send the art agent the player blocks of `ART-BRIEF-CONSOLE-GRADE.md` §1 (the owner sends them; no agent does).

**Done when:** the owner has scored the 12 shots, every hoops and fight mode has a fresh score, and the city's worst frame is 61 draws or
fewer both ways up.

## Phase 2 — A rig with real hands (approved 2026-12-21)

**Build**
- The 22 bones stay: same names, hierarchy and bind. Add the 30 finger bones (Mixamo's names, as the art brief asks) and twist bones in the
  forearms and upper arms, as **optional** joints.
- Gate 0 (`lib/babylon/anim/rigNormalize.ts`) accepts a 22-bone body and an extended one. `REQUIRED_BONES` does not change.
- Every existing clip plays unchanged. A pose library drives the fingers when a clip has no finger tracks.
- The owner's DeepMotion takes carry finger motion (phase 4). Test how clean it is here; use it where it reads well, and the pose library
  where it does not.
- 16 hand poses `[P]`: ball palm, dribble, shot release, rim grab, fist, open guard, staff, blade, board grab, racket, bat, club, steering
  wheel, gear shift, phone, wave.
- On phones, distant bodies drop the extra joints.

**Done when:** Gate 0 passes both rigs and still rejects a broken one, the 22 joints match today's pose for every clip in a parity test, and
no finger passes through the ball in the hold and dribble shots.

## Phase 3 — Console bodies and faces

| Part | Today | Target, desktop and TV | Source |
|---|---|---|---|
| Head | 8,217 triangles | 12,000 or more | PLAN-ART bar A |
| Whole body | 26,756 | 35,000-45,000 | PLAN-ART bar A |
| Face | 51 shapes, blinks, effort, shout | speech, pain, focus, taunts, wrinkle maps `[P]` | — |
| Skin | one shared colour map, `art.skinScatter` 0 | own face maps, scattering on | PLAN-ART bar A |
| Hair | 960-2,759 | 12,000-20,000, tips that move | PLAN-ART bar B |
| Jersey | 1,640, no texture | up to 8,000, folds and `art.clothSway` | PLAN-ART bar B |

**Build:** one male, one female and the owner first. The owner's scan is one 97,219-triangle mesh with clothes, hair and face baked in, so
it can never show emotion: it is remade (PLAN-ART decision 9). Then the 24 rivals. Phone versions are generated.

**Done when:** in a blind vote of 20 players on gameplay-camera shots, at least half pick FEL over 2K and at least 80 % pick FEL over Jump
Force `[P]`. Every phone row holds.

## Phase 4 — Captured motion

**What exists already** (measured 2026-12-21 from the files). The owner's DeepMotion takes are in the **FEL-unity** repo and on his Mac mini at
`~/Developer/FEL-unity/assets/mocap_bvh/`: 47 `.bvh` files, one of them a byte-for-byte copy (`My_Movie_196_v2`). A further take,
`IMG_0242_customModel_….bvh`, is only in the mini's Downloads. That is **47 different takes, about 16.7 minutes**, mostly at 30 fps. Every
one has **30 finger joints with movement in them**. This repo's scripts and fixtures name 8 of them.
- `SEGMENTS.json` beside them holds rough cuts, and `MOCAP_MANIFEST.md` has an empty "movement" column that only the owner can fill.
- `ElijahDunkMSDunks` has a preview but no file in the folder. It is missing until the owner finds it.
- `scripts/mocap/**` and `scripts/body/**` read `~/Downloads/fel-mocap-sources/`, **which is no longer there**. Restore it from FEL-unity, or
  point the scripts at the new place, before this phase. The CMU takes lived under the same path and need finding too.

**Build**
- Use those takes first: label, cut and retarget them, then list what is still missing. Only the gaps need a new capture day.
- 250 captured moves led by the owner `[P]`: 60 dunks, 50 dribbles and gathers, 40 starts, stops and turns, 40 contacts and falls, 40 fight
  moves, 20 car entries and exits. They come in through `mocapRetarget.ts`.
- Motion matching for running and cutting, built on the shipped `inertialize.ts` and `animPolish.ts`, not beside them.
- Finishes that adapt in the air: switch hands, absorb a bump, hang longer.
- Hits and falls that follow the direction and force of contact.
- A signature walk, dribble, jumper and celebration for each named rival.

**Done when:** every court mode shows 2 or fewer hard pops a minute (19-64 on 2026-11-12), planted feet slide 3 cm a frame or less at p90,
and a press shows motion within 100 ms on a phone.

## Phase 5 — Gameplay depth

**Build**
- **Hoops:** remove each hidden roll the re-score still finds. A move wins because the defender leaned; a shot falls because it was timed.
- **Fights:** one input grammar in all five modes. Every press answers or queues. In September, Showdown ate 32 of 40 presses.
- **Boards, field and racket sports:** one feel pass each against its own locked game.
- **Reasons to return:** rivals with names and habits, a street ladder across the districts, ratings that change how you move.
- **Moments:** hit-stop, camera and crowd on big plays only.

**Done when:** hoops and fights both score 7 of 10 or better `[P]`, 0 presses are ignored, and every loss has a reason on screen.

## Phase 6 — Driving feel

**Build**
- A pure car model beside `core/KartModel.ts`: weight, four-wheel suspension, tyre grip, handbrake slides, surfaces. Karts are untouched.
- One car on the existing Harbor Circuit, away from the city row.
- Pad triggers, keyboard, and touch with optional auto-throttle.
- Chase, bonnet and driver's-seat cameras. Engine, tyre and wind sound from speed and load.
- Write the art agent's **car brief**, with every moving part as its own named mesh.

**Done when:** a press reaches the car within 100 ms, a parked car sits still, and 5 playtesters can tell a grip car from a drift car
unprompted `[P]`.

## Phase 7 — Cars, inside and out

The shipped kart bodies and `sedan.glb` cannot be reused: each is **one mesh with one material**, so no wheel turns, no door opens and no
panel takes its own paint.

Six original designs `[P]`: street hatch, sport coupe, muscle car, off-roader, team van, concept car. No real brand, badge or model.

| | Exterior | Interior |
|---|---|---|
| Moving parts | wheels, steering, doors, bonnet, boot, windows | steering wheel, pedals, shifter, needles |
| Working details | headlights, brake lights, indicators, plates | live gauges, radio, dash lights, mirrors on desktop |
| Materials | paint, glass, chrome, rubber, dirt, scratches | leather, fabric, plastic, stitching |
| Triangles `[P]` | 60,000 desktop, 12,000 phone | 25,000 desktop, 8,000 phone |
| Loads | always | only when you get in |

You walk up, open the door, sit, and your hands hold the wheel. A friend or partner can take the passenger seat.

**Done when:** getting in and out has no cut or teleport, hands stay on the wheel at full lock, and all six hold 60 fps on desktop.

## Phase 8 — Garage, ownership and upgrades

**Build**
- One free starter car for everyone. The rest are earned through play and parked in Pit Row Garage and at Your Place.
- Upgrades with a cost, keeping `racing/garage.ts`'s rule that no vehicle is best at everything:

| Upgrade | Improves | Costs you |
|---|---|---|
| Engine | top speed and pull | grip out of corners |
| Tyres | cornering | top speed |
| Suspension | stability, or jumps | the one you don't pick |
| Brakes | stopping distance | tyre wear on long races |
| Weight reduction | everything that turns | holding your line in contact |
| Drivetrain | launch, or drift | the one you don't pick |

- Looks only: paint and finish, wheels, body kit, spoiler, underglow, plate, horn, seats, dash trim.
- A class number on every car; online races match by class.
- **Dunk over your own car** in Flight Night, from the car-dunk key art (`docs/world-concepts/`).

**Needs the owner first:** one new table for owned cars, on the `OwnedWearable` pattern (call 4). Until then the garage saves on the device.

**Done when:** a car, its upgrades and its paint come back after a sign-in on another device, and the server rejects a car the account does
not own.

## Phase 9 — The open world (driving approved 2026-12-21)

The city is 1,344 × 1,088 m with 10 m streets. At 40 m/s a car crosses it in 34 seconds, so speed needs its own road.

**Build**
- **Roads:** city streets stay slow, about 20 m/s `[P]`. A coast highway joins Lanternside to the Coast & Islands zone, with the load
  hidden in a tunnel.
- **People first:** pedestrians step aside and the car brakes itself near them. No one can be hit. The square and Venice's park stay
  car-free.
- **Traffic:** up to 20 cars on desktop, 6 on phones `[P]`.
- **Streaming:** the load ring stretches ahead with speed.
- **No menus:** walk onto a court and the run starts there; pull up to a line and the race starts there. Every menu still works.
- **Things to find:** street races, drift zones, jumps, pickup challenges, dunk spots, car meets, creatures, hidden courts.
- **Life:** the day cycle and weather already built, once the owner has looked at them (`city.lifeTime` and `city.weather` ship 0).
- Update `lib/adventure/city/cityVehicles.ts` and its tests, which still state the 8 December rule.

**Done when:** you can drive from Venice to the Coast with no loading screen, something moves in view for all of a 60-second sample, and
the `city` row holds.

## Phase 10 — The side-by-side ship test

- Re-shoot the 12 shots beside the originals and re-run the blind votes.
- Every touched row on real phones, both ways up (the owner's device checklist).
- Knobs go on one at a time, each with its way back.
- Bodies, cars, upgrades and roads are data documents, so Nexus Studio can open them later.

**Done when:** the owner approves the before-and-after book and every feature he approved is live.

---

## The owner's calls

**Answered 2026-12-21:** in the next passes; driving in the city, yes; finger and twist bones, yes.

**Still open** (none blocks phases 1, 2 or 6):

| # | Call | Recommended | Needed by |
|---|---|---|---|
| 1 | Label the existing takes, then book a capture day for the gaps only | yes | phase 4 |
| 2 | The look: realistic in sports, stylised in story and fights | yes | phase 3 |
| 3 | Anything that affects a car's speed is earned, never sold | yes | phase 8 |
| 4 | One new table for owned cars | yes | phase 8 |
| 5 | Lock Forza Horizon as the car benchmark | yes | phase 6's sign-off |
