# Homes and cities: the plan (lane/homes-cities, 2026-12-28)

**State (2026-12-28, night): slices 1 to 5 are built behind `homes.on` and `homes.build`, both 0** (section 13 says what differs from the plan). The owner's words are in
`docs/OWNER-DECISIONS.md`, "owner 2026-12-28 (chat)". `assumption:` marks a guess.

## 1. What exists (read in the code on `40b994c0b`)

| Piece | Where | State | Use for this lane |
|---|---|---|---|
| The city's map: 21 x 17 pieces of 64 m, 12 districts and edges, each with a look | `lib/adventure/city/cityLayout.ts` | works | the ground for plots and buildings |
| Blocks: a 10 m street on every piece edge, a 54 x 54 m lot inside | `cityBlocks.ts` `lotOf`, `pieceContent` | works, placeholder boxes | a plot replaces one lot, as a door's lot does (`cityDoors.doorLot`) |
| 100-odd named places, read from the spec | `cityPlaces.ts`, `docs/world-locations.json` | many built, the rest dark arches | names come from here; never invent a second list |
| **Your Place, `sts.home`**, a named place in Stormside | `cityPlaces.ts:18`; spec section 3.3 | **not built**: a dark arch at (336, 195) | this is the home's door. Spec: profile, week, history, bookings, trophy shelf, card binder, the partner follows you home |
| The interior kit: a room is data (size, palette, items of 19 kinds) and becomes one mesh plus its solids | `interior/roomKit.ts` | works, on | **the inside of every template**. The header says: add a kind here, never a second kit |
| Going in and out: a room built at a far corner of the map, city not drawn, position saved at the door | `interior/cityRooms.ts` `mountRooms`, `RoomDoor` | works | going in and out of every building and home |
| Rooms already behind doors: arts, sports, edges, the Corner Store, Evolution Hall, Classroom, Help Desk | `cityArts`, `citySports`, `cityEdges`, `cityStormside.ts:307`, `cityHouseRooms.ts` | on | six measured with `scripts/probes/homes-cities`: 362 to 502 triangles of `ROOM_MAX_TRIS` 6,000 |
| Door cards with "Go inside" and real pages; closed rooms say "Opens soon" | `app/play/city/artsCard.tsx`, `cityClosedRooms.ts`, `lib/nav/rooms.ts` | works | every template use goes through `cityOpensSplit`, so closed rooms stay lines |
| People: stands with day routines; at most 6 on a phone, 3 a stand | `cityLifePeople.ts:116`, `cityTime.ts` | people on; the clock `city.lifeTime` is 0 | a building's keeper and visitors come from these caps |
| Bike racks and the board | `cityVehicles.ts` | on | board and bike parking at home |
| Dressing for districts and rooms | `lane/quality-waves-3-7`: `cityDressKit.ts`, `interior/roomDress.ts` | built, off, being landed | build on it; do not write another street or room dresser |
| The Nexus document: objects with position, turn, scale; sanitiser; limits; undo stack; snap; stamps; publish gate; budget meter | `lib/nexus-studio/{doc,commands,snap,stamps,publishGate,budget}.ts` | works; `/studio` is founder and admin only | the save and the editor. No building or room object type exists in it |
| Account save for Studio projects: ages 13 and over, 1 MiB a project, 20 projects | `StudioProjectSave` in `prisma/schema.prisma`; `cloudSave.ts` | table in the schema; behind `STUDIO_CLOUD_SAVE_ENABLED` | a home can travel in it with no new table |
| Share links | `share.ts` | behind `STUDIO_SHARE_ENABLED` and a pending table; adults make, signed-in open; Studio audience only | later, for published buildings, not for homes |
| Your party in the city | `cityPresence.ts`, `server/netd/src/togetherRules.ts` | built, `city.presence` 0 (waits for a server redeploy and a two-phone test) | visits. **There is no friends list in the code read so far: "friend" today means a party member** |
| The Sanctuary, the partner's garden, its door in Stormside piece (8, 11) | `lib/sanctuary/**`, `cityDoors.ts` `sts.gardengate` | on | the home garden links to it; care and growth stay there |
| Achievements: mastery tiers, garden ribbons, story progress | `lib/rewards/badges.ts`, `sanctuary.ribbons` | badges built, `rewards.masteryBadges` 0 | the trophy wall reads these, never a copy |
| Slopes, blocks and floors the player walks on | `lib/babylon/adventure/world/pieces.ts` | works; boxes along the axes only | walls, floors, stairs (a ramp). Things turn in quarter turns until this changes |

**Missing:** a building format, any furniture placing in the world, a plot, a home save, stairs and roofs in the kit, a second storey inside,
a build mode, enterable versions of the house, apartment, barber (The Chair may have an arts room: check), court house, clinic, school and garage as
reusable templates.

## 2. Numbers that decide the design

- City phone row (`mobileBudget.json` `city`): budget 76 draws and 56 meshes, and measured **76 and 56**. There is no room at the worst
  place, which faces Venice.
- Stormside's stop reads **45 / 24 upright, 45 / 27 sideways** (OWNER-DECISIONS line 2448, FEEL-PANEL "city-finish"; a cloud test machine,
  not a real phone). So about 31 draws and 29 meshes are free there.
- The first plot goes in Stormside for that reason. Pieces **(7, 11), (7, 12), (8, 12)** hold only four placeholder blocks and eight
  props and no walk-up ring. (7, 11) is x 288..352, z 256..320, across the street from the partner's Garden Gate at (354, 288).
- Rooms from the kit read about 35 draws and 12 meshes on a phone with the city hidden (`cityHouseRooms.ts` header).
- Nothing in this plan has been measured on a real phone.

## 3. The design in plain words

**Your home.** You start with a finished small house on your own plot in Stormside, next door to your partner's garden. Change as little or
as much as you like: pick another template, or take walls away and add your own. Outside is part of the city. Walk through the door and the
inside loads, as every city room does today.

- **Building:** a grid of 2 m squares, walls 3 m high, two floors. Floors, walls, door walls, window walls, roofs, stairs, fences, paths.
  Paint and materials are free. A green outline means it fits; a red one says why in words ("It would block the door").
- **Furnishing:** 0.25 m steps, quarter turns, recolour, and small things can stand on tables and shelves.
- **Never lost:** every change can be undone; a template swap keeps the old home in one spare slot; you can always walk from the gate to the
  front door, and the tool refuses anything that breaks that.

| Thing | What it does |
|---|---|
| Hoop in the yard | shoot around; its card opens the 1v1 and 3-point pages |
| Home gym | opens the training page (`/train`) |
| Trophy wall | your real mastery tiers, garden ribbons and chapters; empty frames show what to earn next |
| Wardrobe | opens the Closet (`/closet`) |
| Music corner | plays our own songs; opens `/play/music` |
| Garden | your partner visits; its gate opens the Sanctuary |
| Board rack, bike rack | ride away from home |
| Landing pad (large plots) | the travel lane's plane or partner lands here |

**The city.** One template for each kind: house, apartment, corner store, barber, cafe, gym, court house, arcade, studio, clinic, garage,
market, school, community centre, rooftop. Each has a door, a room, a keeper with a day, and one or two uses that open something that exists.
The clinic opens the recovery and breathing pages and makes no health promise. The arcade shows only approved made games. A use whose page is
closed reads "Opens soon". Existing rooms move onto templates one at a time, looking the same.

**The look.** Lanternside is ours: a coastal city of warm stone, painted shopfronts, awnings and lanterns, and each district keeps the colours
in `cityLayout.ts`. Rules for every template: a ground floor you can read from across the street (door, sign with a picture, one awning), roofs
that differ in outline, lit windows at night, no real brand or place name. Day and night use `city.lifeTime`, which is 0 until the owner sees it.

**Tools.** One set of rules, two screens: build mode in the game, and the same parts and templates on a "Buildings" shelf in Nexus.

## 4. One template format (PROPOSED, not coded)

A new pure module, `lib/homes/`. It reuses `RoomItem` and `KitKind` from the room kit, `GroundPiece` for solids, and the Studio's sanitiser rules.

```ts
interface BuildDoc {
  kind: 'fel-build'; v: 1; id: string;
  template: string;                       // which template it began as
  use: 'home' | 'shop' | 'barber' | 'cafe' | 'gym' | 'courthouse' | 'arcade' | 'studio' | 'clinic' | 'garage'
     | 'market' | 'school' | 'community' | 'rooftop' | 'road' | 'strip' | 'ramp' | 'dock';
  name: [number, number];                 // two picks from word lists: no typed text
  size: [w: number, d: number];           // in 2 m squares
  parts: BuildPart[];                     // outside and structure
  items: BuildItem[];                     // furniture, inside or in the yard
  sockets: BuildSocket[];
}
interface BuildPart { id: string; p: string; c: [x: number, floor: 0 | 1, z: number]; t: 0 | 1 | 2 | 3; m: number; col: number } // m, col: list numbers
interface BuildItem { id: string; k: string; at: [x: number, y: number, z: number]; t: 0 | 1 | 2 | 3; col: number; in: boolean; on?: string } // on: the thing it stands on
interface BuildSocket { id: string; kind: 'door' | 'exit' | 'use' | 'keeper' | 'land' | 'moor' | 'ride' | 'partner'; at: [number, number, number]; t: 0 | 1 | 2 | 3; r: number; len?: number; opens?: string } // opens: a key in our own link table, never an address
```

- **Checks on reading:** unknown parts dropped, numbers clamped, lists capped, colours and materials only from our lists. No address, no code,
  no typed words and no drawing can be stored, so there is nothing for a teen's home to be screened for.
- **In Nexus:** an optional `builds?: BuildDoc[]` on `StudioProject`, as `stamps` and `modes` were added (`doc.ts:146`): no version change.
  Caution: the sanitiser drops keys it does not know, so a device with older code would lose homes on save. Keep the device copy separately.

**Seams with the other two lanes (proposed; neither lane had pushed a plan when this was written):**
(a) every solid from a home carries `owner: 'player'` and one question, `buildProtected(x, z)`, is true over the whole plot; world-change asks it
before any change. (b) Roads, strips, ramps and docks are templates with `land`, `moor` and `ride` sockets (place, heading, length) that travel
reads. (c) A world change is saved apart, as `{ buildId, partId, state, until }`; it never edits a `BuildDoc`.

## 5. Saving

- **Today, no new table:** the device copy under its own key (`fel.homes.v1`), autosaved, for everyone including guests.
- **On the account, still no new table:** one Studio project that holds the home, in `StudioProjectSave`, for ages 13 and over. It waits on the
  owner's server switch, and the owner should read whether the privacy text's "Studio projects" covers a home.
- **Not the Adventure save:** `StudioProjectSave` fits better. The Adventure save is 48 KB, 256 flags of at most 256 characters, and its account copy is for adults.
- **What a table would add:** visiting a friend's home while they are away. One row a home (owner, document, who may enter). Ask the owner then.

## 6. Limits for phones (all first guesses, [TUNE])

| Limit | Value |
|---|---|
| Plot | 16 x 16 squares (32 x 32 m) |
| Parts, items inside, items in the yard | 300, 120, 40 |
| Home's outside near you | 1 mesh for solid colours, 1 for glass and lights: at most 4 draws with shadows |
| Home from far away | a few boxes in the city's one far mesh: 0 extra draws. FEEL-PANEL says that mesh is near its triangle cap: measure first |
| Inside | the kit's 6,000 triangles; only while you are in it; the outside is not drawn |
| Neighbours' plots | 1 real plot near you; the others are templates |

The build tool shows a "Room left" bar in plain words and refuses the piece that would pass the limit. The phone row is never raised.

## 7. Controls

| | Phone, one thumb | Pad | Keyboard |
|---|---|---|---|
| Aim | drag anywhere; the piece sits above the thumb | left stick moves by squares | arrows or mouse |
| Place | tap the big button | A button position | Enter or click |
| Turn | tap the turn button | shoulder buttons | R |
| Next piece, next group | swipe the shelf along the bottom | d-pad | Q, E, number keys |
| Pick up, paint, remove | tap a thing, then three buttons | X, Y, B positions | F, P, Delete |
| Undo | button | d-pad down held | Ctrl+Z |

Buttons at least 44 px, no text under 12 px, colours always with a name.

## 8. Who sees a home, and how things are earned

- Visits are live and by invitation, for party members, using the party connection that exists. No strangers, for teens and adults alike
  (owner 2026-12-08: "your party only walks your city"). Visitors can look and use things, never change or take them.
- Shown: the home, its picked name, trophies the player chose. Never: body results, weight, coach, bookings, wallet, messages, real name, or
  where someone lives. A teen's look stays on their device, as now.
- Unlocks come from playing and training: chapters, mastery tiers, training weeks, partner bond, finds on the coast. A full starter set, paint
  and materials are open from the first minute. No price is set here; anything for coins waits for the owner.

## 9. Art we can use, and art we lack

- **Usable now:** the kits already in `public/models/props` (CC0, credited in `lib/credits/credits.ts`): nature 28 models, racing 17,
  mini-arena 9, skate 8, fences and a planter 4, minigolf 2; our own Venice set; plus the code-drawn room kit.
- **There is no furniture and no house model in the repo.** Slices 1 to 6 use code-drawn pieces and look like today's city rooms.
- **To ask for (art brief, UNFINISHED):** a modular wall, roof, door, window and stair set; about 40 furniture pieces; shopfront signs and
  awnings; one shared painted texture. Any new outside kit needs its licence checked, a credits entry and the owner's yes to add it.

## 10. The slices, in order (a day or less each)

Every slice ships off behind `homes.on` 0 and `homes.build` 0 (neither knob exists yet).

| # | Slice | Test | Film |
|---|---|---|---|
| 1 | `lib/homes`: format, parts list, checks, place / move / turn / paint / remove with reasons, undo, room-left count, device save; the starter house and the Corner Store as templates; a build turned into boxes and solids | junk in, clean out; save and load give the same home; gate to door always walkable; far under the triangle cap; same input, same home | none |
| 2 | The starter house stands on Stormside (7, 11); its door goes inside through `mountRooms`; `sts.home` opens the profile pages | room door, way back, saved position; city phone row re-measured | day, phone and desktop |
| 3 | Furnish: place, move, turn, recolour, stack, on touch, pad and keys | a scripted player on all three inputs | one-thumb phone |
| 4 | Things that do something: hoop, gym, trophies, wardrobe, music, garden, racks | every use opens an existing page or says "Opens soon"; trophies match the real record | home tour |
| 5 | Build piece by piece: walls, floors, roofs, stairs, second floor | cannot seal yourself in; stairs walkable | house built from nothing |
| 6 | Five city templates with keepers: barber, cafe, garage, school, apartment | people caps, phone row, links | a street, day and night |
| 7 | The rest of the templates; roads, strip, ramp, dock with travel | travel lands and leaves by the sockets | with travel |
| 8 | The Buildings shelf in Nexus and the publish check | Studio round trip; older project still loads | editor |
| 9 | Account copy (owner's switch), then visits by party invitation | ages, quota, two tabs | two phones |
| 10 | The coast plot | coast phone row | sunset |

## 11. Questions only the owner can answer

1. **Where is the first plot?** Recommended: Stormside, beside the partner's garden, because the phone has room there and the story starts
   there. The coast plot second.
2. **What earns a bigger home?** Recommended: story chapters and training weeks, never coins.
3. **May a home be saved to the account in the Studio project table that exists?** Recommended: yes, after reading the privacy words once more.

## 12. What was open, and how it was settled

- **The seams, as built.** (a) `lib/homes/plot.ts` `buildProtected(x, z, margin)` is the one question before anything changes the ground, and
  every solid of a home has an id that starts `home.`. (b) A `BuildDoc` carries `sockets` (`land`, `moor`, `ride`, with place, quarter turn, length):
  the travel lane's plan (section 3) asks for `strip | ramp | dock | road` with place, turn, length, width and rise; those are `use` values here, and
  the socket gives the place, turn and length. (c) World changes are kept apart and never edit a `BuildDoc`. `lane/world-change` had no branch to read.
- **Rooms that exist already, so no second template is made for them:** the Corner Store has its room (`cityStormside.ts`), The Chair and the arcade are
  arts places (`cityArts.ts`), the gym rooms are sports places (`citySports.ts`). When the city's templates come, those doors keep their cards and only
  their walls and furniture change.
- **Pages:** the home gym opens `/train/today-drill` and `/train`; the wardrobe `/closet`; the music corner `/play/music`; the garden and the partner's
  basket `/play/sanctuary`; the hoop `/play/onevone` and `/play/threepoint`. `lib/homes/homes.test.ts` holds that each exists and is in an open room.
- **Art:** no outside kit is needed. `scripts/homes-kit` makes ours (section 13).
- **What earns a bigger home** (coordinator, reversible): story chapters and training weeks, never coins. Today nothing is locked: the plot is one size,
  and every piece, colour and template is open. The unlock list came with the second size (`lib/homes/unlocks.ts`; `homes.unlocks` 0 = nothing locked).

### The question for the owner: may a home be kept on the account?

> Your home is kept on the phone you built it on. If a player changes phones, they start again. We can keep a copy on their account, in the table
> that already holds Studio projects: ages 13 and over, only their own, deleted with the account. A home holds numbers from our own lists (which
> piece, where, which colour), never typed words, pictures or an address. **May we turn that on?** Recommended: yes.

**Built behind `homes.account` 0** (`lib/homes/account.ts`, `app/play/city/homeAccount.tsx`). What it needs from you: the yes, the server switch (`STUDIO_CLOUD_SAVE_ENABLED`, with `NEXUS_STUDIO_ENABLED`), and your reading of one sentence.
Draft of that sentence, **not in the app and not in any policy page**: "If you build a home in the city, we keep its layout (which pieces, where, and
which colours) with your account so it follows you to a new device. You can delete it at any time, and it goes when your account goes."

## 13. What was built, and where it differs from the plan

- **The kit is ours and made from code:** `scripts/homes-kit/build_kit.py` (Blender as a Python module, outside the project; not a dependency) writes 50
  pieces twice, for a computer (46,246 triangles for all of them) and for a phone (13,764), with soft edges, baked corner shade and paint slots, and one
  grey trim sheet for every wall, floor, roof and thing. To change a piece: edit the script, run it, run `scripts/probes/homes-cities/thumbs.mjs`.
- **A home is three meshes at most** (`lib/homes/build.ts`): painted things, glowing things, and soft contact shade. The inside carries its own baked light:
  lamps make warm pools, windows throw daylight on the floor.
- **Walls and the roof follow the floor.** The plan had walls and roofs placed one by one; one tap on "Bigger house" is easier with a thumb, and there is
  never a hole or a house without a roof. Windows, doors, archways, inner walls, railings, fences and paths are still placed one by one.
- **The plot is 16 by 14 squares** (32 by 28 m), so the west blocks of the lot stay.
- **The yard hoop shoots.** Its card has a small timing bar; no score is kept past the visit and nothing is paid.
- **Pad:** left stick aims, right stick looks round, A chooses and sets down, X picks up, Y next colour, shoulders turn, B lets go or takes away or
  leaves, d-pad left and right walk the shelf, d-pad down undoes. **Keyboard:** WASD or arrows, Enter, R, Delete, Ctrl+Z, and [ ] to look round.
- **Nexus:** the Buildings shelf holds the six city templates, the three homes, and "Your home" once this device keeps one. A placed building is one object
  (`type: 'building'` in `doc.ts`, `buildings?` in the export: absent in every older project, so nothing else changes). Its walls, frames and roof take our named
  colours. It is drawn by the same code as in the city (`buildingLayer.ts`), all of a venue's buildings in three meshes at most, and its whole plot counts in the
  publish check. The AI builder and the Hub do not place buildings yet: the Hub pins the list's text by its hash, so both sides must be told together.
- **Built after that (2026-12-29), every one behind a switch at 0:** a second floor and stairs (`homes.upstairs`), what a bigger home is earned by (`homes.unlocks`), the other eleven templates
  (`homes.nexus`), visits by party invitation (`homes.visits`, waits for the party server), the coast plot (`homes.coast`), light in the windows (`homes.night`), somebody at the older rooms' desks
  (`homes.doorsFolk`). `docs/handoff/homes-cities.md` has the pictures, the phone's numbers and what waits for whom.
- **Then the Corner Store's walk-in door** (`homes.cornerDoor` 0).
- **Not built:** the partner walking home with you in the city, a lighter far version of the house (its cost never asked for one).
