# World change: what magic and heavy blows leave behind (lane/world-change)

Started 2026-12-28. **Slices 1 and 2 are built and filmed (world.change 0). Parts marked OPEN are not designed or not checked.** Owner's subject: magical attacks that change
the environment, in the open world. `lane/magic-fx` draws the spell; this lane keeps and draws what stays. `assumption:` every number
below is a first cut nobody has seen or felt.

## 1. What is there today (read in the code on `40b994c0b`)

| Thing | Where | State |
|---|---|---|
| Coast ground, one height function | `lib/adventure/coast/zoneLayout.ts:154` `terrainY`; `surfaceY` adds the decks | works; fixed, nothing can change it |
| What the sim stands on | `coast/zoneWorld.ts` `coastGroundY` -> `surfaceY` | works; animals (`zoneCreatures.ts`) and `walkable` read `surfaceY` too |
| Drawn Coast ground | `coast/zoneView.ts` `buildTerrain`: a 2 m grid near you, 8 m far, 64 m pieces, not updatable | works; 2 m is too coarse for a crater (section 5) |
| City, Venice, story and yard ground | flat pieces: `adventure/world/pieces.ts`, `city/cityWorld.ts` | works; a wrapper round `WorldSource.groundY` would do |
| Eight bolts, partner cone and burst | `adventure/magic/{spells,index}.ts` | work in the Adventure. A bolt never touches the ground: it flies level for 20 m, through hills, and ends |
| Fights and magic on the Coast, in Venice and the city | `CoastZoneMode.ts` `zoneMoveOnly`, `VeniceHubMode` | thrown away on purpose. `lane/open-fire` adds `world.showMoves` (0), which lets them play. **This lane shows nothing there without it** |
| `wall` and `zone` spell shapes | `magic/spells.ts` `IMPLEMENTED_SHAPES` | in the contract, not built |
| Charged ("heavy") spell | none | missing: only the partner's burst is strong today |
| Grey land coming back | `world/ch2/grey.ts`, `city/cityRestore.ts`, `lib/worldLife` | works by story flag and place. Reuse; do not build a second |
| Things that break | nothing in the open world (only fight arenas, `combat/arenas.ts`) | missing |
| Foes and walls | `combat/monsters/brain.ts` `steer`: straight at you | no way round a wall: they would push against it for ever |
| Save | device save, 48 KB, 256 flags, strings to 256 letters (`adventure/save/save.ts`) | enough for this without a new table |

## 2. The table

In code: `lib/adventure/change/table.ts` (`WILD`). One result a cell; a strong cast (0.8 and up: the burst, later a charged bolt) by
fire, lightning, light, shadow or a slam also opens a crater in ground, sand, plants or grey land.

| | ground | sand | rock | wood | plants | water | ice | metal | grey land |
|---|---|---|---|---|---|---|---|---|---|
| fire | scorch | scorch | scorch | breaks | burnt clear | nothing | melts | scorch | nothing |
| water | puddle | puddle | puddle | puddle | flowers | pushed | thicker | puddle | puddle |
| earth | stone up | stone up | stone up | breaks | stone up | stepping stone | shatters | nothing | stone up |
| wind | swept | swept | swept | nothing | bends flat | pushed | swept | nothing | swept |
| lightning | scorch | scorch | scorch | breaks | burnt clear | charged | shatters | wakes | nothing |
| ice | frost | frost | frost | frost | frost | path | path | frost | frost |
| light | flowers | flowers | flowers | flowers | flowers | nothing | nothing | wakes | colour returns |
| shadow | dim | dim | dim | dim | dim | dim | dim | dim | nothing |
| slam | crater | crater | breaks | breaks | crater | pushed | shatters | nothing | crater |

What each is good for: **stone** is cover (standing: a wall), a way up or a jump (running: a ramp), a landing step (in the air: a
pillar). **Path**: cross deep water. **Crater**: low ground. **Burnt clear and swept**: a hidden way or a find shows. **Breaks**: a way
through or a find. **Wakes**: a lift, lamp or gate. **Puddle** puts out scorch and carries a charge. **Dim**: foes lose sight of you.
**Colour returns**: the story's own act, and the one change that stays.

**Where people live** (`SOFT_OF`: city, Venice, a town): no hole, stone, fire, dark patch or breaking. Those become a chalk mark,
bent grass or nothing. Ice, puddles, flowers and light stay, for a minute at most. **Still** places (a home, the hub, ranked, staked,
the royale until it has its own design): nothing changes.

## 3. The state

`lib/adventure/change/state.ts`: `ChangeField`, a list of at most 48 stamps (6 craters, 6 stones, 10 ice, 24 flat marks), filed by 8 m
cell. A stamp: `{ id, k, x, z, y, r, len, yaw, h, src, t0, until }`.

- `land()` = the place's height with craters; `over()` = stone and ice on it. **`terrainY` stays as authored** (props, houses, foam and
  sound read it at load); the change goes into `surfaceY`, which the sim, the animals and `walkable` read, and into the drawn patch.
- Overlaps take the deepest bowl and highest stone, never a sum. Order does not matter; no pit grows.
- Stone sides are upright and it rises over 0.35 s: a body above it is lifted, not walled in.
- Ice under a body never goes, by time or by fire. Without this the water's edge rule (`WaterEdge.hold`) would put a player back where
  they last stood, which is by then deep water.
- Heals: frost 25 s, ice 30, stone 20, puddle 45, scorch 120, crater 180, flowers 240, brush 300; it also heals while you are away.
- Stays: only named places brought back, through the restore flags that exist. The save cannot grow.

**Saving without a new table (OPEN: designed, not built).** One or two story flags a zone, `chg.<zone>.0`, each up to 256 letters: about
12 letters a stamp (kind, x, z, size, heading, seconds left), so about 20 stamps a flag. No save version bump. Not needed: a database table.

## 4. From a cast to a change (built: `lib/adventure/change/cast.ts`)

Listen, do not edit combat or magic files: after each host step read `host.magic.bolts.shots`; a shot that was active and is not has
landed. Bus `spell:cast` gives the partner's cone (force 0.7) and burst (1). A bolt is 0.5. Spent more than 3 m up: nothing.
- **Ice**: if water starts within 4 m ahead, a path 11 m long and 4.4 m wide from your feet along your aim; cast again to go on (from ice, up to 9.5 m before its end).
  Ice lies 5 cm over the water and rises over 0.35 s: it lifts a body that stands knee-deep on the last path's edge.
- **Earth**: 2.5 to 5 m ahead of you; wall 5 x 1.9 m, ramp 5 m long to 1.7 m (run at 7 m/s or more), pillar 1.3 m round and 1.6 m high.
- Raised stone and rising ground stop bolts, both sides'. A foe's bolt never shapes the ground.
- **Pad, keyboard, touch**: no new button; how you move picks the shape, so all three are the same.
- Slam: HEAVY is a hop and straight down (in the air: straight down). OPEN: finishers too; ask fight-moves which event says so.
- With a foe locked a spell is an attack and shapes nothing.
- The Coast lends four spells (ice, earth, fire, light): the story teaches only two so far. `assumption:`

## 5. Drawing it, and the phone

Measured headless here, one crater 2.8 m in radius and 0.63 m deep, worst gap between drawn and stood-on ground: **2 m grid 0.29 m, 1 m
0.13 m, 0.5 m 0.09 m, 0.25 m 0.03 m**. So today's ground mesh would float or sink the feet by up to 29 cm. Built: the touched 2 m squares are cut out of the
near mesh (index list only) and drawn in one shared patch at 0.4 m (160 squares, 8,000 triangles at most), its outer edges on the 2 m
lines so there is no crack; with a wider rim the worst gap is 4.4 cm. Marks are colour on the same squares, so they cost no draw.
Asking the height: 0.60 us today, 0.64 with an (empty or one-crater) field, on this machine; not a phone figure.

| Place | Measured draws / limit | Room | Use |
|---|---|---|---|
| Coast | 136 / 164; but its own check `PLACE_DRAWS` 87 is full (`scripts/coast-zone-budget-tests.ts:86`) | to agree | patch 1, stone 1, ice 1, flowers 1 = 4 at most (tested) |
| City | 76 / 76 | **none** | marks must ride in magic-fx's two shared draws, or free a draw first |
| Venice | 67 / 67 | **none** | the same |
| Story | 81 / 86 | 5 | after magic-fx |

Name new meshes `__change_*` or the light rig makes them cast shadows. Reduced motion: no shake, no flash; marks fade in.

## 6. Bodies, foes, people

- Foes: a wall must not be a place to hide for ever. Give the brain one question, `wayRound(from, to)`: the nearer end of the stone in
  the way (built 2026-12-29 for the story, §8b). Stone lasts 20 s either way.
- In the air a block is not a wall (`movement/air.ts` `tryLand`): a jump into a stone ends on top of it. As everywhere today.
- Vehicles and mounts use the same ground question; craters are shallow enough to run through. OPEN: rider, bike and board not run.
- People and animals: stone never comes up under them; they step away (the herd's own `flee`); no change does damage to anyone.

## 7. Seams with travel and homes-cities (a proposal; their plans were not written when this was)

- (a) `KeepOut { id, minX, maxX, minZ, maxZ, why }`, why = home, placed, people, road, spot. homes-cities hands over every home and placed
  thing: nothing at all happens there. travel hands over roads, strips and docks: flat marks and ice may lie there, no hole, no stone.
- (b) Raised ramps are ground, so any way of moving can use them; no special case.
- (c) One record, Nexus Studio's transform (`nexus-studio/doc.ts` `StudioTransform { p, ry, s }`): `{ id, layer: 'change' | 'home' | 'venue',
  type, t: { p, ry, s }, ... }`. A stamp maps to it as p = (x, y, z), ry = yaw, s = 1, with r, len, h and seconds left beside it.
- Others see it: send stamps by id; the host of the party owns the list. Same stamps, same ground (tested). OPEN: which channel.

## 8. Slices

| # | Slice | Knob | Test | Film |
|---|---|---|---|---|
| 1a | table and state | none | `lib/adventure/change/change.test.ts` | none (built) |
| 1b | Coast reads it (`surfaceY`, sight, animals keep off stone); `cast.ts`; keep-outs for decks, houses, spots | `world.change` 0 | real host: cast ice, cross to Reef Rock | none |
| 2 | draw it: patch, stone, ice, marks; budget check | same | drawn against stood-on under 5 cm; at most 5 draws | crater, wall, ramp, path, pad and phone size |
| 3 | save and heal while away; foes go round; people step away | same | round trip; foe gets round a wall in 5 s | a foe and a wall |
| 4 | breaks, burnt brush, finds, slams, dark machines | `world.breaks` 0 | each opens its way | one puzzle |
| 5 | grey land in the wild, through the restore flags | `world.restore` 0 | stays after a reload | grey to colour |
| 6 | soft marks in the city and Venice, inside their draws | `world.changeSoft` 0 | no draw added | the square |
| 7 | party sees the same | `world.changeShared` 0 | two hosts, same ground | two screens |

## 8b. The next place: the story worlds' open ground, between chapters (three lines, 2026-12-28)

1. **Where:** the open ground roaming already uses (`roam/data.ts`), never while a chapter runs. Not Skyfield yet: the city's phone row is
   full (76 of 76); the story's has 5 draws free (81 of 86), and mine needs 4 at most, so breakable things wait there.
2. **What:** the same table and `ChangeCaster` through a `storyPlace` over `groundYOf`'s flat pieces; ground is one flat mesh there, so the patch
   lies in a hole cut in it. Spells are the player's own (nothing lent). Keep-outs: gates, rails, camps' markers, challenge circles, people.
3. **First to prove:** foes. They walk straight, so a wall would hold them: `wayRound` in lock-swarm's brain, a foe past a wall in 5 s, and
   scripted fights before and after, so stone is cover and not a way to win for free. Built on `lane/join-13` once this branch is in it.

**Built 2026-12-29, all OFF; where it differs from the lines above.** No hole is cut in the story's floor: the arena where the groups roam is paved with
the old court, so a hole there would cut the court. Marks there, and in the city and Venice, are painted by the magic effects' own two draws
(`change/marksPen.ts`), so the story costs one draw of ours (a stone) and not four. The walk is bent after the foe has decided it
(`change/story/foes.ts`), so the crowd rules are untouched. Ice paths need water: there is none there. Slice 3's save of craters was dropped: they last three minutes.

**Section 2's "good for" list, built 2026-12-29** (`world.changeReact` 0): wakes (old lamps on Palm Key), swept, puddle and charge, dim. Not built: finds that show
under burnt or swept ground, and water that is pushed: nothing in the game needs either yet.

## 9. For the owner (the coordinator answered all three the recommended way on 2026-12-28; the owner may overrule)

1. **How long should craters and stone stay?** Recommended: stone 20 seconds, craters 3 minutes, brought-back land for ever.
2. **May other players' magic change ground you stand on?** Recommended: only your own party's, never strangers'.
3. **May a frozen path or a pillar skip a part of the story?** Recommended: yes in free roam, no while a chapter runs.
