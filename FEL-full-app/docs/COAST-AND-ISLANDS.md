# The Coast and islands as story ground (quality pass 25, audit Phase 15, 2026-12-23)

Phase text: "…side stories, then the Coast and islands and the multiverse worlds and planets."

This is the map of what the Coast is today, what this pass added, what still needs art, the phone budgets, and the calls
that are the owner's. Nothing here was seen, heard or played: every claim below is read from code or counted by a test.
The earlier build plan is `docs/COAST-ISLANDS-PLAN.md`; this file does not replace it.

## 1. What exists today

There are four shores in the game. Only one of them is "the Coast".

| Shore | Route | Walkable? | How you get there | What is there |
|---|---|---|---|---|
| **The Coast & Islands zone** | `/play/coast` | Yes: 640 × 384 m, about 60 % sea | The boat at Venice's pier spot (`venue.coastDoor`, ships 1), from the hub or from inside the city | See below |
| Venice hub beach | `/play/venice` | Only a 14 m band of sand (x −110…−96). The waterline, the jetty and the sea are outside the rim | It is the hub | The boat stop to the Coast. The sea is one shader mesh: backdrop |
| City: Harborline | `/play/city?at=harbor` | Yes, flat tarmac (x −32…928, z 448…640) | City fast travel | Container stacks, cranes, doors to Velocity Kart, Free Run and the warehouse skate. No boardwalk, pier or quay edge exists: the land simply meets a wall where the water starts. The sea is flat colour in the far mesh: backdrop |
| Surf (`/play/surf`) | mode | No: a board ride, no walking | The Coast's "Break" spot, the city's Break door, the Play list | Its beach, headland and pier are backdrop for the ride |

So "the Coast" for story purposes is the Coast & Islands zone. The rest of this file is about it.

### The zone (lib/adventure/coast/zoneLayout.ts, zoneTown.ts; frame: metres, north is −z, sea to the west)

| Place | Kind | Walkable | How you reach it on foot | What you can do there today |
|---|---|---|---|---|
| The Landing | jetty | yes | you arrive here | the boat back; the Sanctuary gate sign beside it; a Shellhopper in the shallows |
| The Harbour Town | street, 4 houses, market strip | yes (houses are walls) | inland from the Landing | 3 townsfolk (two give a quest); the kart start line |
| The North Beach | sand | yes | north along the sand | the beach volleyball net; the coach; an Ember Gull in the dunes |
| The South Beach | sand | yes | south along the sand | the surf spot |
| The Back Field | level grass behind the dunes | yes | over the dunes | nothing |
| The Boardwalk Bridge | deck | yes | from the north beach | a walk over water |
| **Palm Key** | island, r 34 m, hill 3.5 m | yes | over the bridge | the golf tee; a Palm Glider |
| The Sandbar | shallows, 0.45 m deep | yes (wade) | from Palm Key's south shore | nothing |
| **Reef Rock** | island, r 24 m, hill 6 m | yes | wade the sandbar | the Reef Stone creature (a quest sends you) |
| **Gull Key** | islet, r 15 m | yes (while `coast.zoneGrow` is 1, as shipped) | wade the sandbank from Reef Rock | nothing |
| Open sea | water | no on foot: deep water is a wall and turns you back | riding a partner swims it, behind `coast.rideRule` (ships 0) | — |

**The three islands exist as geometry.** They are terrain you stand on, drawn and streamed today. This pass did not have to
invent an island, so it did not: no new island, no new art.

Also in the zone, each behind its own existing switch: a creature log (on), three quests (on), four sports doors (on), twenty
pieces of sea glass (`coast.seaGlass`, 0), a mini-map (`coast.wayfinding`, 0), gulls (`coast.gulls`, 0), richer ground
(`coast.richGround`, 0), riding and swimming (`coast.rideRule`, 0).

**Backdrop only:** the sea plane and sea floor, the sky, the boat at the jetty (you cannot board it: the spot opens a card),
the gulls, and every palm, bush and rock (props are not solid).

**No clock, no weather, no tide.** `CoastZoneMode` has no day part, no weather layer and no tide. The sandbar is always at low
water. A place can therefore only say which day parts suit it, from the device's clock.

**Not there:** combat (the creatures "never fight"), roaming foes, traversal (`lib/adventure/traverse` is mounted only in the
Venice hub and the city), a second player, any story scene.

## 2. What this pass added

All of it is data and hooks. Two switches, both ship 0, group "Coast · quality pass 25".

### `coast.ground` (0): the Coast described as ground — `lib/adventure/coast/coastGround.ts`

- **Ten named places** (the table above), each with standable spots, what is already there, how you reach it, the day parts
  it suits, a one-line mood for a writer, and what art it lacks.
- **Seven walk lines**: polylines a person can walk end to end. A test walks every metre of each one against the real ground:
  standable, outside the houses, never more than the movement sim's 0.45 m step in a metre. Only the two wading lines cross
  water.
- **Anchors** other systems can read:
  - 8 **story anchors** (`COAST_STORY_ANCHORS`): a spot, clear room, a facing, day parts, and what the spot is good for. For
    pass 24's side stories. No story file was edited; they import these when they want them.
  - 5 **event spots** (`COAST_EVENT_SPOTS`): three are used by the activities below, two are free.
  - 2 **roaming-zone candidates** (`COAST_ROAM_ZONES`), in pass 18's own `RoamZone` shape, on the Back Field: level to 5 cm,
    40 m or more from every door and townsperson. **Not wired.** Roaming runs inside the Adventure's story worlds and the Coast
    is not one. They are picked ground, waiting for a decision (section 6).
- `groundAnchors(kind?, part?)` is the one way to ask. With the switch 0 it returns an empty list.
- `validateCoastGround()` is the authoring check: run it after adding a spot.

On its own this switch changes no screen. Nothing asks for the anchors yet.

### `coast.events` (0): three things to do — `coastEvents.ts`, `coastEventsView.ts`, `app/play/coast/eventPrompt.tsx`

| Activity | Where | When | Steps (verbs that already exist) |
|---|---|---|---|
| Tidy the beach | North Beach | morning, midday, evening | walk to three bits of litter, then stay 2 s at the bin |
| Light the sandbar | Palm Key shore → the Sandbar → Reef Rock | evening, night | wade to three lantern posts, then stay 3 s ashore on Reef Rock |
| Show the lookout | Palm Key | morning, midday, evening | walk up the hill in two legs, jump once at the top, stay 3 s |

- One is on offer at a time, in an order fixed by the day. At most two finished a day.
- It starts when you **stop** at its ring marker for 0.6 s. Walking or running through the ring starts nothing.
- Nothing is timed and nothing fails. Walking 90 m away ends it quietly and it is not offered again that day.
- **No reward of any kind**: no coins, credits, XP, reputation or stat. A thank-you line, and a count kept on this device
  (`localStorage`, key `fel.coast.events.v1`). Nothing goes to the server.
- A scripted player finishes each one in a test, walking only over cells the zone lets a person stand on, from the Landing.
  That is the ground plan, not the movement sim and not a person.

Why its own state machine: the city's World Events machine (pass 15, `cityEvents.ts`) reads its event list from its own
module and takes none in, so a Coast event could not be added without editing that file. The Coast's machine is the same
shape with the list handed in. The city's file is untouched.

### Not built, and why

- **`coast.dress` (a dressing spec from pass 10's scenery kit).** The brief asked for it only if no island existed. Islands
  exist. Beyond that, the kit (`cityDressKit.ts`) streams city districts only; using its geometry builder directly would load
  the city's door and block modules into the Coast page, builds on flat ground only (the Coast slopes), and the Coast's place
  guard has no draws of headroom (87 of 87, counted 2026-12-28). Each place's `needsArt` line says what it wants instead. Kit scenery is vertex-colour
  stand-in work, not final art.
- **A lookout climb with traversal.** Traversal is not mounted on the Coast, and the kit would read the sea's edge as a ledge
  to climb. The lookout is a walk.
- **A tide.** No tide state exists to read.

## 3. A finding: two islands pinch at the top

An island's waterline wobbles with the angle from its centre. At the very centre that angle swings through every value inside
a metre, so the terrain height jumps: about **2 m inside one metre at the top of Reef Rock**, about 0.6 m on Gull Key. Palm Key
is level on top (its hill is already at full height there). The Reef Stone's home is exactly on Reef Rock's centre.

This pass changed nothing in the terrain (it is a tuned, shipped landform). The new spots stand a few metres off the two
centres (`REEF_HIGH`, `GULL_HIGH`), and a test records the pinch. Worth a look on Reef Rock's summit.

## 4. What needs art

Everything on the Coast is stand-in or kit work today. Per place, in the code as `needsArt`:

- **The Landing**: planks, posts and one boat. No mooring posts, crates or lamp.
- **The town**: the four houses are coloured boxes with gable roofs. The market is the Venice boardwalk kit.
- **The beaches**: palms and rocks only. The surf spot is a ring and a stretched ball standing in for a board. No waves break.
- **The bridge**: no rail, no lamps.
- **Palm Key**: the lookout has nothing to mark it.
- **The Sandbar**: no posts or pools. The "lantern posts" in the activity are words in a prompt: nothing is drawn at them.
- **Reef Rock**: nature-kit rocks on a bare cone. Nowhere for a story to end.
- **Gull Key**: palms on a mound.
- **The Back Field**: flat grass.
- **The creatures** wear the Adventure's placeholder creature body.
- **This pass's marker** is a plain ring. The litter, the bin, the lanterns and the visitor in the three activities are
  **not drawn**: the prompt says they are there. That is the honest state: the activities are playable as steps, not as scenes.

## 5. Phone budgets

| Budget | Where held | Now / limit |
|---|---|---|
| `coast_zone` measured row | `lib/babylon/config/mobileBudget.json` | draws 136 / 164, meshes 67 / 81, textures 63 / 76 MB, skinned bodies 5 / 6 |
| Place triangles | `scripts/coast-zone-budget-tests.ts` `PLACE_TRIS` | 42,844 counted / 42,900 (2026-12-29) |
| Place draws | `PLACE_DRAWS` | 87 counted / 87 (2026-12-28; this table said 83 when it was written) |
| Place textures | `PLACE_TEX_MB` | 10.16 / 10.6 MB |

What this pass costs with both switches on, counted from the code and **not measured on a phone**: one ring mesh, one draw, no
texture, 40 triangles (a flat 20-segment ring, counted from its builder), only while a marker is within 130 m. `coast.ground` costs nothing drawn. With both at 0
the zone draws exactly what it did: a test holds the mesh count and that storage is never read.

**The place guard counts the ring (wave 8, 2026-12-28).** `eventsCost()` in `scripts/coast-zone-budget-tests.ts` reads the
marker's cost from `coastEventsView.ts` (`COAST_EVENTS_ADDS`, `COAST_MARKER_TESSELLATION`) and adds it to the place when
`coast.events` ships on. As shipped (0) it adds nothing and no budget number changed.

**A finding: there is no room for it.** The place counts 87 draws of 87 today. With `coast.events` on it is 88: one over.
The guard prints that as a finding and does not fail on it (the switch ships 0); the day `COAST_EVENTS` ships 1 its two
`PLACE_DRAWS` checks count the marker and fail by themselves. Triangles fit: 42,884 of 42,900. Before the switch is turned
on, the owner either raises `PLACE_DRAWS` by one (the measured row has room: 136 of 164) or a draw is freed. Anything further
drawn on the Coast should be added to that guard first: there is no room left.

For any **new** island or islet, the bar it would have to meet is the one the existing three already meet: it lives inside the
64 m streaming pieces, uses only the seven prop models already loaded (no new file, no new texture), and the worst piece stays
under `PLACE_TRIS` and `PLACE_DRAWS`.

## 6. Owner decisions owed

1. **Turn on `coast.events`?** Unplayed. Look for: where the chip sits on a phone (check it against the mini-map if
   `coast.wayfinding` is also on: this pass did not see either), whether the ring reads on sand and over the shallows, whether the steps are too
   far apart for a young player (the lantern wade is about 110 m of wading).
2. **Should Coast activities pay anything?** Today: nothing. The city's pay reputation only.
3. **Do restless foes belong on the Coast at all?** The zone is gentle by design and its creatures never fight. Two candidate
   zones are picked on the Back Field if yes. **Still not wired (wave 8 looked again and did not force it).** Roaming is
   mounted on an Adventure host, and the Coast page is not one. What it would need, none of which exists on the Coast:
   (a) a fight: the combat system, the five foes' bodies and brains, a player who can strike, guard and be hit, and what
   happens when the player goes down; (b) the roaming port's reads (`roam/director.ts` `RoamPort`): a camera yaw, a
   line-of-sight test against the Coast's ground, a body budget, the partner as a second; (c) safe ground declared for the
   Coast (its doors, townsfolk, creatures and sports spots) in roaming's own `SafeSpot` shape; (d) a place in the Coast's
   phone budgets, which has none left (section 5); (e) the owner's yes to this question. Registering the Coast's zones the
   way pass 26's worlds register theirs (`worlds/registry.ts`) is the small part and is ready; the fight is the large part.
4. **Names.** Every place name is a placeholder or a draft: The North Beach, The South Beach, The Back Field, The Sandbar are
   this pass's drafts; the rest are the zone's own `[PLACEHOLDER]` names.
5. **A tide or a day and night on the Coast?** There is neither. The lantern wade is offered in the evening by the device's
   clock, in a zone that looks the same at every hour.
6. **Reef Rock's summit** (section 3): leave, or smooth the island tops.
7. **Dressing.** Whether to spend the Coast's 4 spare draws on kit scenery for one place (the lookout is the best candidate),
   knowing it is stand-in work.
8. **Harborline has no waterfront.** If the city's harbour should be story ground too, it needs a quay edge first.

## 7. For whoever writes the stories

```ts
import { groundAnchors, COAST_STORY_ANCHORS, placeById } from '@/lib/adventure/coast/coastGround';
groundAnchors('story', 'evening');   // [] unless coast.ground is on
```

Each anchor has `at`, `r` (clear room), `yaw`, `parts`, `place` and `use`. The Coast runs on the Adventure host, so a scene
there has the player and one partner; it has no combat and no second player.
