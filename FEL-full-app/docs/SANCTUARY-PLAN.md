# The Sanctuary: the partner's home garden (plan, lane/sanctuary)

**The owner, verbatim (2026-11-25):** "Let's improve the sanctuary to feel like the chao gardens and improve the whole partner
customizable monster partner experience." This is the owner's go for the Sanctuary (it was on hold: "don't start Kaelor or the
Sanctuary without the owner's go"). Recorded in `docs/OWNER-DECISIONS.md` (2026-11-25).

**What "chao gardens" means here: a feel benchmark only**, as every benchmark game is in this repo (`docs/world-concepts/README.md`
§5: "Chao Garden is already renamed the Sanctuary"). We take the *feel*, and nothing else:

- a cozy home garden where your creature partners live, wander and react to you;
- you feed, pet, play with and train them;
- care visibly shapes how they grow and evolve;
- small cosmetic exhibitions, such as races;
- a strong attachment loop: you come back because *they* are there.

Nothing is copied: no name, creature design, art, UI, sound, item name or exact mechanic. The garden is built on our own partner
system (the Evolution Garden's species and stages, the Adventure's partner and its save), from the kits already in the repo.

---

## 1. What exists today (read from the code, 2026-11-25, `lane/finish-release` at `d42217a2`)

| Piece | Where | What it gives the Sanctuary |
|---|---|---|
| Species, stats, stages | `lib/babylon/core/EvolutionGarden.ts` `SPECIES`, `Companion`, `trainFromEvent` | Three placeholder species (cinderpup, strideraptor, gardenite), each with base stats, a **training bias** per play family (court, combat, board, precision, rhythm) and three stage labels. A stage comes at 25 × n training XP. |
| Branch flavour | `lib/babylon/core/FusionColosseum.ts` `evolutionBranch` | The top stat picks a line: War (strength, power), Swift (speed, agility), Sage (the rest). `[TUNE]` names, used by nothing yet. |
| The partner | `lib/babylon/adventure/partner/` (`defs`, `species`, `evolution`, `index`, `brain`, `fusion`) | `PartnerDef` (a creature or a character, a name, an element, 8 attributes, a bond 0..100, moves). Creatures train from Adventure play through the Garden's own bias (`trainCreature`, scaled by `ADVENTURE_TRAINING_SCALE` 0.1) and evolve one stage at a time. Bond sets the fusion tier. |
| The save | `lib/babylon/adventure/save/` | The Adventure save on the device (`fel.adventure.save.v1`), sanitised field by field; the account copy waits on the owner's table (`ADVENTURE_SERVER_SAVE_ENABLED` false). **Story flags** (up to 256, id-safe keys, a number, a boolean or a string of up to 256 characters) already carry the Coast's creature log and quests without a schema change or a version bump. |
| The picker | `components/adventure/PartnerPicker.tsx`, `lib/babylon/adventure/story/party.ts` | First run: a creature (one of the three species) or a character (a Creator slot plus an element), and a name (sanitised). Written to the device save. |
| A partner in a place | `lib/adventure/coast/zonePartner.ts`, `zoneLife.ts`, `CoastZoneMode.ts` | The Coast walks with the save's partner (or a loaned default that is never saved) and keeps it caught up. Its creatures wander near home (`CreatureHerd`, deterministic). |
| The body | `lib/babylon/adventure/world/view.ts` `buildCreatureBody` | A capsule and a sphere in the element's colour, scaled by stage, a flat wing from stage 2. Owned by look-world; the Sanctuary reads it and does not edit it. |
| The BR's partner | `lib/babylon/adventure/br/bond.ts` | A partner as a summon, shards as stages for a match. Not used by the Sanctuary. |
| Kits | `public/models/props/nature/` (Kenney CC0: oak, default and detailed trees, bushes, rocks, grass, a fence), the grass ground texture (`visual/groundTextures`), the `park` backdrop | Enough to dress a 60 × 60 m garden with no new art. |

## 2. What is missing for a great partner experience

1. **A home.** The partner exists only as a follower in fights and walks. There is no place where it simply *lives*.
2. **Care.** Nothing you do *for* the partner exists: no feeding, petting or play. Bond grows only from fights.
3. **Growth you can see.** Training is invisible (a number in the save). The body has one shape per stage, the same for every
   species and every way it was raised. Two players' partners look alike.
4. **It is not yours.** A name at first run, nothing else: no colour, no accessory, no card that shows who it is.
5. **A reason to come back.** No mood that asks for you, no small events to show off a partner you raised.
6. **Doors.** Nothing links the story, the Coast or the picker to a partner's home.

## 3. The design

### 3.1 The space (slice 1)
`/play/sanctuary`, a 60 × 60 m walled garden, laid out after the greybox (`docs/world-concepts/partner-garden-greybox.jpg`):

- **centre:** the feeding plaza (a round stone plaza with a fruit basket);
- **north-west:** a half court with a 10 ft rim (the exhibitions start there later);
- **north-east:** a pond (not walkable: the edge turns you back, as the Coast's water does);
- **east:** a climb wall with ledges (dressing in slice 1; a training spot in slice 3);
- **west:** a sand pit;
- **south:** a rest shelter (where tired creatures sleep) and the gate;
- **fruit trees** around the plaza; **crystals** as glowing procedural shapes.

The player walks it on the Adventure host exactly as on the Coast (movement only: no fights), with the same camera rig, input
mapper and touch deck. Nothing shipped is retuned.

**Who lives there.** Your partner (the save's; a player with no partner yet is offered the existing picker on the spot, and until
then walks with the Coast's loaned default, never saved). Beside it, **residents**: the two Garden species you did not pick, as
hatchlings, so the garden is never empty, and each Coast creature you have **met** comes to visit (the owner's "one partner plus a
creature log (befriend; later phases)"). `assumption:` residents are cared for but do not fight or fuse; only the partner does.

**Garden life** (pure, deterministic, `lib/sanctuary/life.ts`): each creature wanders inside its home area, idles, sits, and
**sleeps** at the shelter when its energy runs low (or at night later). When you come near it **notices you** ("!"): a creature that
likes you runs over and greets you (a hop and a heart), a shy one looks and keeps its distance. Your partner **follows** you when
you call it, and wanders on its own when you let it go.

### 3.2 Care (slice 2)
Walk up to a creature: a card shows its name, its mood and its hearts, and three actions.

- **Feed.** Fruit grows on the garden's trees; walk under a tree to pick what is ripe (a basket of up to 6). Three placeholder
  fruits, by colour (`[PLACEHOLDER]` red, blue and gold), each leaning growth a different way in slice 3. A fed creature eats
  (a chewing bob, crumbs, a heart). A full one turns its head away and nothing is wasted.
- **Pet.** It wiggles; hearts rise. A sleeping creature wakes up happy.
- **Play.** You throw a ball; it runs after it, brings it back and bounces.

**The readout and the rules** (cozy, nothing punishing, nothing random or paid):

- **Mood** 0..100 (shown as a word and a face: happy, content, sleepy, hungry). Care lifts it; it drifts slowly back to "content"
  while you are away. It never drops to sad from neglect alone.
- **Fullness** 0..100: a fruit fills 30; it empties over about 3 hours of real time. Below 30 the creature is hungry and says so.
- **Affinity** (hearts, 0..5 from 0..100): it only grows. Each kind of care has a small cooldown and a daily soft cap, so ten
  minutes of tapping is not worth more than a visit a day. That is what makes the loop an attachment loop and not a grind.
- **Saved** in the Adventure save as one story flag per creature (`sanctuary.c.<id>`, a short string), the Coast log's way: no
  schema, no save version, device only under the save policy.

### 3.3 Growth that shows (slice 3)
- **Care trains.** Each care action becomes a Garden training event through the Garden's own `trainFromEvent`, so each species'
  bias decides what it grows into: the red fruit is `combat` (power), the blue `board` (agility), the gold `precision`
  (mental), play is `court` (speed), a pet `rhythm` (recovery) at half; the climb wall (later) is `board`. One care action is a
  full-quality Garden session event (`sanctuary.careTrainScale` 1; the Adventure's per-hit 0.1 is for one event a hit), at most
  7 training XP a day, so stage 1 takes about four days of care and stage 2 about a week more, never more than a stage a day.
  Each species takes to some care only (a pup cares little for blue fruit): finding out what yours likes is part of raising it.
- **The branch** is the existing `evolutionBranch` rule: the top stat picks War, Swift or Sage (the code's `[TUNE]` words, shown
  as placeholders).
- **The body shows it.** A new procedural body (`lib/sanctuary/body.ts`, the Sanctuary's own; the shipped placeholder is not
  edited): one silhouette per species (a four-legged pup, a two-legged strider, a round sprout), eyes, and per stage more size
  and longer limbs. Per branch: **War** grows horns and mass, **Swift** longer legs, ears or fins and bigger wings, **Sage** a
  glowing crest. All code on primitives, no new art.
- **Care moves the bond** (the fusion tier) behind its own switch.

### 3.4 Make it yours (slice 4)
- **The name**, editable on the card (the jersey-name sanitiser, as the picker uses).
- **A tint** from a short list, and **accessories** built from primitives (a scarf, a bow, a cap, a bell). Every one is free and
  chosen, never random or bought; some open with affinity (a heart count), none with money.
- **The partner card**: the body in a small turntable, the name, species, stage, branch, hearts, the top three stats and the days
  together. Shareable later (outward-facing is the owner's).

### 3.5 Garden Exhibitions (slice 5)
Cosmetic runs between partners and residents on a fixed course around the garden (the sand pit, the climb wall, the pond's edge).
The result comes from the creatures' stats and a fixed course: no luck roll, no currency, no XP, no item. A ribbon flag on the
card for a win, and that is all. `[PLACEHOLDER]` "Garden run".

### 3.6 Persistence (slice 6)
Everything above lives in the Adventure save: the partner's growth in `PartnerDef` (as the Adventure already writes it), and the
garden's own state in `sanctuary.*` story flags. A guest's stays on the device; a signed-in player's goes to the account only
when the owner turns the Adventure account save on. **No schema change.** If the flags outgrow the 256-flag cap, the next step is
a `sanctuary` field in the save (a version bump with a migration test), still not a table.

### 3.7 Doors (slice 7)
A "Visit the Sanctuary" door from the Adventure's end card, from the Coast (a gate sign by the Landing), and from the picker's
confirmation ("Meet them at the Sanctuary"). Behind one switch, off until the owner OKs the listing.

### 3.8 The alignment axis (slice 8; the owner's second direction, 2026-11-25)
The owner, verbatim (relayed by the coordinator): **"Look at Sonic Adventure battle 2- how they had the heaven and hell and chaos
chaos. We could plan something similar."** Taken as an idea and a feel only, like the garden reference: no names, designs, UI or
exact mechanics. Every name below is a neutral `[PLACEHOLDER]` the owner replaces; "Hero", "Dark" and "Chaos" are not used.

- **An axis of its own**, separate from the training line (§3.3: War / Swift / Sage here; the brainstorm's Sand / Ember / Tide /
  Court stay proposals): **Pole A** at one end, **Pole B** at the other, **Neutral** between (-100 … 0 … +100).
- **What moves it** (`lib/sanctuary/alignment.ts`, planned): how you treat the partner (a pet toward A; sparring, a new rough-play
  action on the sand pit, toward B), what you feed it (gold toward A, red toward B, blue neither), how you play in the Adventure
  (calm precision and rhythm toward A, combat toward B, a little per event), and which partner you raised (each species and element
  starts with a lean: a sprout a little toward A, a pup a little toward B). At most 6 a day either way. No drift from neglect.
- **Its look** (past ±60): Pole A a halo, a lighter tint, soft rising motes and a calm idle; Pole B a spiked crest, a deeper tint,
  ember motes and a restless idle. Neutral is plain. All code on the existing body; palette and motes are the owner's call.

### 3.9 Two themed gardens (slice 9)
Beside the Sanctuary, one garden per pole, through a second gate. A partner that reaches ±80 unlocks its pole's garden for good.
Each is the same 60 × 60 layout re-dressed from the shipped kits (the Kenney nature kit, the crystals, the court) with its own mood,
light and palette (a bright, soft one for Pole A; a dusk, ember-lit one for Pole B). The lighting moods are the depth-audit lane's
files: the garden asks for an existing mood, or asks the coordinator before adding one.

### 3.10 Rebirth and the apex form (slice 10)
- **Rebirth** is a deliberate choice on the partner's card, offered only to a partner that is well cared for: two weeks at its last
  stage, four hearts, a happy mood, and care on at least 4 of the last 14 days (two visits a week is enough; a visit a month is
  not). It starts again as a hatchling and keeps 35 % of what it had gained over its species' start, its bond, its hearts and half
  its alignment. It changes the partner's stage, so it waits for the owner (it would take a flyer back to a hatchling in the
  Adventure).
- **The apex form** (`[PLACEHOLDER] Apex form`): a partner in its third life or later, at its last stage, with a maxed bond (100),
  five hearts, and its alignment held past ±80 for 14 days in this life. Its look is the owner's call (a placeholder: both marks
  softened into one, a slow shimmer). Earned only through long-term care: never random, never paid, never bought.

**Measured (the headless sim, `lib/sanctuary/alignment.test.ts`, on the garden's own rules; days from the first visit):**

| Player | Stage 2 | Pole look | Pole garden | Rebirth 1 | Rebirth 2 | Apex form |
|---|---|---|---|---|---|---|
| Dedicated (a full visit every day, some Adventure play), toward Pole A | 8 | 9 | 12 | 22 | 44 | **63** |
| Dedicated, toward Pole B | 8 | 8 | 11 | 22 | 44 | **63** |
| Casual (two short visits a week, a little Adventure play) | 26 | 33 | 69 | 40 | 82 | **139** |
| Neglected (a visit a month) | 241 | 331 | 481 | never | never | **never** (2 years simulated) |

So the apex form is about nine weeks of daily care for a dedicated player and about twenty weeks for a casual one; a neglected
partner never gets there. The sim found one gap on its first run and the rule was fixed before this table: a monthly visitor
could be reborn after about 14 months, because hearts only grow; "care on 4 of the last 14 days" closes it. `assumption:` a day of
Adventure play earns about 1 bond (fusions, shared knockouts) for a dedicated player.

---

## 4. The slices, their switches and their bars

Every slice is behind a feel knob (`lib/feel-panel/knobs.ts`, group "Sanctuary"). Off restores the slice before it exactly. The
route stays unlisted (noindex, in no mode list or picker) until the owner OKs the listing.

| # | Slice | Knob(s), shipped value | Ships | The bar |
|---|---|---|---|---|
| 1 | The space | `sanctuary.residentsOn` 1 (residents; 0 = your partner only), `sanctuary.noticeM` 7 (how near a creature notices you) | **ON** at its own unlisted route | Phone rig (390 × 844, DPR 3, CPU ×4 for load, 3 runs a side, interleaved with **tennis** as the control): time to move and p95 frame time within the control's noise; draw calls ≤ 450 and active meshes ≤ 300 (the Adventure's phone budget). Pictures: arrival, the plaza, the pond. Headless: the life sim is deterministic, keeps every creature in its area and out of the pond, and a creature that likes you reaches you. |
| 2 | Care | `sanctuary.careOn` 1, `sanctuary.fruitRegrowSec` 45, `sanctuary.basketMax` 6 | **ON** (no rewards: mood, fullness and affinity live only in the garden) | Headless care sim: a scripted visit (pick, feed, pet, play) moves mood, fullness and affinity the expected way; the save round-trips through the real sanitiser; 1,000 pets in a minute stay under the cap; 3 hours away empties fullness and leaves affinity alone; no key outside `sanctuary.*` changes. Rig: p95 with care running within the slice-1 noise. Picture: hearts over a petted partner. |
| 3 | Growth that shows | `sanctuary.careTrainOn` **1** since 2026-12-01 (care trains the partner's stats and stage), `sanctuary.careTrainScale` 1, `sanctuary.careBondOn` **1** since 2026-12-01 (0.5 a care, 2 a day), `sanctuary.growthLookOn` 1 (the line's marks on the body) | Body **ON**; training and bond **OFF**: they are progression (XP-like), the owner's call | Headless 30-day sim per species × three care diets: stages arrive on the Garden's thresholds, the diet picks the branch, the same inputs replay the same partner, one day can never move more than one stage. Contact sheet: 3 species × 3 stages × 3 branches. |
| 4 | Make it yours | `sanctuary.renameOn` 1, `sanctuary.tintOn` **0**, `sanctuary.accessoriesOn` **0** | Rename and card **ON**; tint and accessories **OFF** (palette and art direction are the owner's) | Save round trip; the sanitiser rejects junk; nothing paid or random (a test walks every unlock and finds only affinity gates). Picture: the card. |
| 5 | Exhibitions | `sanctuary.exhibitionsOn` **1** since 2026-12-17 (measured inside the `sanctuary` row; lane/sanctuary-finish) | **ON**: the Garden run on screen from your partner's card | Deterministic race sim (same stats, same result); the save's only change is a `sanctuary.*` ribbon flag; phone p95 during a race within the control's noise. |
| 6 | Persistence | — | with each slice | Save stays under its 48 KB cap with every flag set; corrupt flags read as defaults. |
| 7 | Doors | `sanctuary.doorsOn` **1** since 2026-12-01 (owner: "Add a door now") | **ON**: Play's chip and the picker's door; since 2026-12-17 also the story's end card (`sanctuary.storyDoorOn` 1) and the Coast's gate sign by the Landing (`sanctuary.coastDoorOn` 1) | Every door lands on the garden and back; the every-screen score of `/play/sanctuary` is not below `/play/coast`'s. |
| 8 | The alignment axis | `sanctuary.alignOn` **0** (the axis moves and is shown on the card), `sanctuary.alignLookOn` **0** (halo / crest, tint, motes, idle) | **OFF**: names, palette and a new player-visible system are the owner's | Headless: the care → alignment paths above (each pole reachable by its care, at most 6 a day, deterministic, no drift from neglect). Pictures: each species at Neutral, Pole A and Pole B. Phone p95 with motes on within the control's noise. |
| 9 | Two themed gardens | `sanctuary.poleGardensOn` **0** | **OFF** until the owner names and colours them | Unlock only past ±80 (headless); each garden's phone p95 and load within the tennis control's noise; pictures of both. |
| 10 | Rebirth and the apex form | `sanctuary.rebirthOn` **1** since 2026-12-01 (owner: "Yes, build it"), `sanctuary.apexOn` **0** (not built) | Rebirth **ON**; the apex form and the axis **OFF** and unnamed | The sim's table: dedicated 28–42 days to the apex form (was 50–110 before the owner's "Make it faster", 2026-12-01), casual more than twice that, neglected never; rebirth refused to a neglected partner; the kept share exact; nothing random (the same care replays the same partner). |

The measuring scripts live in `scripts/probes/sanctuary/`; the headless sims are vitest files beside the code (`lib/sanctuary/`)
and a `scripts/sanctuary-tests.ts` suite (ci-suite finds it).

## 5. Files

New, the lane's: `lib/sanctuary/**` (pure: layout, life, care, growth, save, the page store; Babylon: the garden view and the
body), `lib/babylon/modes/SanctuaryMode.ts`, `app/play/sanctuary/**`, `scripts/sanctuary-tests.ts`, `scripts/probes/sanctuary/**`,
this file. Shared, additive only: `lib/babylon/modes/registry.ts` (one row, not enabled) and its drift test's dev-only list,
`lib/feel-panel/knobs.ts` + `knobs.test.ts` + `docs/FEEL-PANEL.md`, `docs/LANES.md`, `docs/OWNER-DECISIONS.md`, and the per-mode
tables a new mode needs (clip scope, touch verbs, phone budget). Read only: the partner code, the save, the Coast's prop loader,
the shipped creature body. Slice 7 touches the picker and the Coast's and story's end screens, one door each, behind its knob.

## 6. For the owner

**Questions (each has a default the lane takes meanwhile, reversible):**
1. **Names.** "The Sanctuary" (the concept doc's name), the fruits, the mood words, the residents, the branch lines (the code's
   War / Swift / Sage), "Garden run". All `[PLACEHOLDER]` until you name them.
2. **Does care train the partner?** Recommended yes (slice 3 ON): it is what makes care matter. It moves the partner's fight
   stats and stage, so it waits for you. And should care raise the bond (the fusion tier)? Recommended yes, capped per day.
3. **Residents.** The two species you did not pick live there as hatchlings, and Coast creatures you met visit. Recommended as
   built; the alternative is your partner alone until more partners exist.
4. **Tint and accessories.** Which colours and which accessories (slice 4 builds a small set, OFF). Your palette call.
5. **The listing.** When the garden gets its door on Play, Venice, the Coast and the story (slice 7, OFF).
6. **The cast.** Kaelor and the six companions stay proposals; the garden uses the three existing species. Say if you want any
   of the proposals built as partners (that needs art).
7. **The alignment axis (slices 8–10).** The two poles' names and looks, the two gardens' names and palettes, the apex form's name
   and look; whether rebirth (which takes the partner back to a hatchling, also in the Adventure) is wanted; and whether the
   pace above (about nine weeks dedicated, twenty casual) is right for the top form.

**Art the garden would like (not built, no new assets added):** creature bodies (one per species, three stages, rigged for a
walk, eat, sleep and happy cycle), a fruit set, a shelter, a climb wall and a pond edge, care sounds (a crunch, a purr, a chirp),
accessory meshes. Until then everything is code on primitives and the Kenney nature kit.

## 7. Log
- 2026-11-25: plan written (this file). Slices 1 and 2 next.
- 2026-11-25: slices 1–2 built (the garden at `/play/sanctuary`, its life, care, fruit, the save as story flags; ON, unlisted);
  slice 3 built (the line's marks ON; care training and care bond OFF); slice 4's card and rename built (tint and accessories
  modelled, not drawn); slice 5's race modelled and tested (not on screen). Tests: `lib/sanctuary/*.test.ts` (care, life, save and
  roster, growth, custom, exhibition, alignment) and `scripts/sanctuary-tests.ts` (a week of visits: hearts grow, nothing outside
  `sanctuary.*` changes, its own control). Phone rig: `scripts/probes/sanctuary/garden-rig.mts` (against tennis).
- 2026-11-25, measured (`scripts/probes/sanctuary/garden-rig.mts`, phone tier 390 × 844 at DPR 3, CPU ×4 through the load,
  SwiftShader, 3 runs a side interleaved with tennis, the box also running other lanes' suites): time until you can move — garden
  32.1 / 35.6 / 39.4 s, tennis 38.1 / 46.4 / 40.8 s; p95 frame time over a 20 s walk — garden 1159 / 1429 / 1272 ms, tennis
  5482 / 3519 / 3467 ms; per-frame draw calls 251–278 (tennis 61) and active meshes 93, inside the Adventure's phone budget (450,
  300). The garden is not slower than the control on either measure, so slices 1–2 ship ON. Follow-up: the draw count is about
  twice the Coast's (136); merging each creature's still parts would cut it, if a real phone shows the need.
- 2026-11-25: the owner's second direction (an alignment axis, two themed gardens, rebirth and a top form) folded in as slices
  8–10, after the core slices; the model and its headless sim (`lib/sanctuary/alignment.ts`, planned, not wired) measure the pace.
- 2026-12-01 (lane/sanctuary-calls, the owner's picks): **care makes partners stronger** — `sanctuary.careTrainOn` and
  `sanctuary.careBondOn` 0 → 1 (owner: "Turn it on"). The mode's care-growth step is now the pure `growth.ts growFromCare`, tested
  with the real save across two loads on one day (the caps hold: 7 training XP, 2 bond) and a new day (a new allowance).
- 2026-12-01 (lane/sanctuary-calls): **the top-form pace, faster** (owner: "Make it faster"). One place, `alignment.ts`'s top-form
  pace block: `APEX_LIVES` 3 → 2 (the top form after one rebirth, not two), `APEX_BOND` 100 → 50, `APEX_HOLD_DAYS` 14 → 7. The sim
  (`alignment.test.ts`, the same profiles as the table in §3.10): a daily player 63 → **34 days** (9.0 → 4.9 weeks), a twice-a-week
  player 139 → **79 days** (19.9 → 11.3 weeks), a monthly visitor still never. `assumption:` about 5 and about 10 weeks was the
  target; twice a week stops at about 11 because each life regrows to its last stage at the care rates the owner just turned on, which
  this change leaves alone. The §3.10 table above is the pace before this change.
- 2026-12-01 (lane/sanctuary-calls): **the door** (owner: "Add a door now"). `sanctuary.doorsOn` 1 (`lib/sanctuary/door.ts`): a
  Sanctuary chip on Play beside Venice and the Physics Arena, and the partner picker's second confirm, "CHOOSE AND MEET THEM AT THE
  SANCTUARY" (it saves the pick the same way, then walks there). The Coast's gate sign and the Adventure end card's door are not
  built yet. The registry row stays registered and NOT enabled, like Venice's and the Arena's.
- 2026-12-01 (lane/sanctuary-calls): **rebirth built** (owner: "Yes, build it", which includes the story). `lib/sanctuary/rebirth.ts`
  (the plan's §3.10 rule through `alignment.ts canRebirth`), the card's `RebirthPanel.tsx` (what it takes, how far along, a warning,
  a confirm), `sanctuary.rebirthOn` 1. Saved as story flags `sanctuary.rebirth` ("1|count|keep|stage|day"), `sanctuary.last` and
  `sanctuary.days`. Kept: name, bond, hearts, moves, 35 % of gains. Not built: the alignment axis, half-alignment carry, the
  themed gardens and the apex form (OFF, unnamed). `rebirth.test.ts` plays Chapter 1 to the end on a reborn baby partner.
- 2026-12-01, measured once for the record (lane/sanctuary-calls, every pick above ON; `scripts/probes/sanctuary/garden-rig.mts`,
  phone tier 390 × 844 at DPR 3, CPU ×4 through the load, SwiftShader, 3 runs a side interleaved with tennis, port 3997, the box
  shared with other lanes): time until you can move — garden 21.8 / 19.7 / 21.2 s, tennis 23.5 / 20.6 / 23.1 s; p95 frame time over a
  20 s walk — garden 481 / 630 / 617 ms, tennis 1635 / 1071 / 1302 ms; per-frame draw calls 251–266 (tennis 85–102), active meshes
  92–96, inside the Adventure's phone budget (450, 300). The garden is not slower than the control on either measure.
- 2026-12-01: the page rig (`scripts/probes/sanctuary/page-rig.mts`, the real page on a 390 × 844 touch phone) found the partner
  card running under the touch deck (the sticks, JUMP and DASH) on a phone; on a touch screen the card now stops above it and scrolls.
- 2026-12-15 (lane/finish-p6, phase 6 of docs/PLAN-FINISH-10PHASE.md): **the care loop's feel, look and sound, and the garden's phone
  row.** Every care press answers on the rig inside 3 frames (the creature turns to you, its clip starts with a pop, its sound plays
  on the press frame): `lib/sanctuary/careAnswer.ts`, `careSound.ts`. §3.3 growth that shows, all of it: `growthLook.ts` (fullness the
  belly, mood the head and step, affinity the wag, bond a glow, training XP the size between stages, gains the line's part). The
  creature trim (`bodyTrimOn`: still parts merged by material, the eyes batched) and the signs, hearts and ball as shadow movers
  took the fullest garden's worst phone frame from 354 to 232 draws sideways; its row is `sanctuary` in `mobileBudget.json`. The
  climb-wall verb is built as a Train button behind `sanctuary.trainOn` 0 (the owner's call). Numbers: `docs/FEEL-PANEL.md` "finish-p6".
- 2026-12-17 (lane/sanctuary-finish; owner 2026-12-17 "let's finish everything that's specced"): **slice 5 on screen and
  slice 7's last two doors.**
  - **The Garden run** (`[PLACEHOLDER]` name) runs on screen behind `sanctuary.exhibitionsOn`, which ships **1**. It was
    measured inside the garden's phone row, upright and sideways.
    - Your partner's care card offers "Start a garden run". Every creature in the garden runs to its mark on a start line,
      a banner counts 3, 2, 1, and they run the course in lanes.
    - The finish order is the pure model's own result (`exhibition.ts` `race` / `raceMarks`; first over the line wins).
    - A win by your partner adds one `sanctuary.ribbons` flag, the save's only change. No currency, XP or item.
    - Only your own partner can start a run. A loaned partner gets no ribbon.
    - Code: `exhibition.ts` (`GardenRun`, the lanes), `life.ts` (the `toStart` / `race` acts), `raceView.ts` (the line, one
      shadow-mover box), `SanctuaryMode.ts`, `app/play/sanctuary/stage.tsx` (the banner, the finish order, the ribbons).
  - **COURSE changed:** two bends added, (13.5, 2) and (2.6, 0), so that no leg crosses a tree trunk or the plaza basket.
    - Before: `[[0,-9],[-11,-8],[-18,-11],[-12,5],[6,4],[14,-4],[10,9],[2,8],[0,-9]]`.
    - Now: 11 points, about 104.4 m. The run's arithmetic is unchanged.
  - **Doors** (each behind its own switch, plus `sanctuary.doorsOn`):
    - The Adventure's chapter end card has "Visit the Sanctuary" (`sanctuary.storyDoorOn` 1).
    - The Coast has a gate sign by the Landing at (85, 19) (`sanctuary.coastDoorOn` 1). Walk into it and a card opens
      `/play/sanctuary?from=coast`.
    - The garden's corner link goes back to the Coast or the Story.
    - The Coast's sign is a label over the page, pinned to the spot, and draws nothing on the canvas. The reason: the
      Landing's pieces sit at the Coast guard's `PLACE_DRAWS` 87 already, and a drawn ring and sign made 89.
  - Numbers: `docs/FEEL-PANEL.md` "sanctuary-finish".
