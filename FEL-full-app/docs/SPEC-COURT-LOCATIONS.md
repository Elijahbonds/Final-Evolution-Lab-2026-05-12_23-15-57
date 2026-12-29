# Court locations — spec (owner ask 2026-09-05)

Elijah: "let people choose their location in the basketball modes … cherry blossoms, the space one, the forestry one …
keep Venice but add other locations that will be beautiful."

## Owner decisions (2026-09-05, multiple choice)

| Question | Decision |
|---|---|
| When | after the football / three-point proofs on the production bundle |
| Which | **all four**, Blossom Park first: Blossom Park, Orbit, Canopy Court, Night Rooftop; Venice stays the default |
| Picker | on the boot splash before READY, remembered per player, honoured by `?location=` |
| Unlock | free for all in the friend test; the shop hook stays for later |

## The idea in one line

A location is the **environment half** of a venue spec swapped under the **court half**. Sky, horizon backdrop, mood,
surround props, ground surround and ambient particles change; the court, its markings, the hoop, the crowd tiers, the
actors and the camera do not. Play, rim and camera are untouched, so Venice is byte-identical when nothing is chosen.

## Where it plugs in

- `lib/babylon/nexus/venueSpecs.ts` — the three basketball specs (`basketball_dunk`, `basketball_h2h`, `basketball_3v3`)
  keep their court; a `courtLocations.ts` table supplies environment overlays keyed by location id.
- `lib/babylon/core/NexusVenue.ts` — `mountVenue(ctx, key, opts)` gains `opts.location`; it merges the overlay's
  environment / props / ground surround over the spec before building. No mode code changes beyond passing the option.
- Modes: DunkMode, DunkDuelMode, ThreePointMode, OneVOneMode, ThreeVThreeMode read the chosen location from the mode
  config (set by the game component from the splash pick / URL) and pass it to `mountVenue`.
- Picker: `components/games/boot-splash.tsx` gets a location row (thumbnails from `venueThumbs`, one per location) shown
  only for basketball modes; the pick is written to `localStorage` (`fel-court-location`) and to `?location=`.
- Budget: every location is measured with `_vram-diag` on both tiers; a location may not push a mode over 2× the median.

## The four locations (assets on disk only — Kenney CC0 kits, procedural textures; no downloads)

| id | Name | Sky / backdrop | Surround | Ambient | Notes |
|---|---|---|---|---|---|
| `venice` | Venice Beach Court | dusk, 'beach' backdrop (as today) | beach dressing | as today | default, unchanged |
| `blossom` | Blossom Park | soft pink-grey dusk, skyline horizon | nature-kit trees (`tree_default`, `tree_oak`, `tree_detailed`) with the leaf material tinted blossom pink at mount; benches / fence from the suburban kit | petal fall — the slope's snowfall system with pink petal sprites | first to build |
| `orbit` | Orbit | black; procedural starfield sphere; a planet sphere with a procedural blue-white marble texture on the horizon | none — the court floats; white lines on a near-black slab | slow drifting stars | cheapest, best screenshot |
| `canopy` | Canopy Court | deep green-gold dusk under trees | dense nature trees and bushes ringing the court; a painted mural wall behind the hoop (Meshy mural later) | dappled light: a leaf-pattern projection texture on the key light; leaf motes | mural wall painted until a Meshy pass |
| `rooftop` | Night Rooftop | night, lit skyline backdrop | parapet, string lights, rooftop furniture from the suburban kit | light bokeh | all procedural |

## Out of scope

Physics, rim position, court size, camera presets, the crowd, the Meshy mural (untouched), Studio.

## Acceptance

- Venice with no pick renders byte-for-byte as before (capture diff on the dev harness).
- Each location: a gauntlet-style capture on dunk, ones, threes; 0 errors; both tiers under the texture budget.
- The pick survives reload and is honoured by `?location=`; the splash shows the current pick.

## Landed (2026-09-05)

- `lib/babylon/nexus/courtLocations.ts`: the location table, `applyLocation` (identity for Venice / unknown / non-basketball
  specs; strips the dressing kinds and keeps hoop, backboard pole, net, banner, crowd tiers), the pick (`?location=` →
  `fel-court-location` → Venice), and Blossom Park's decoration (procedural cherry trees, petal fall). 4 tests.
- `mountVenue(ctx, key, { location })` applies the overlay before the build, swaps the Kenney prop set, and runs the
  location's decoration under the venue root after the build. `HarnessOpts.location` → `ModeContext.location`; the five
  basketball modes pass it; the four basketball game components and the dev harness read the pick.
- Boot splash: a LOCATION row (ready locations only) on the ready and loading states of basketball splashes; a pick is
  remembered and reloads the route with `?location=`; the splash's eyebrow, tint and art follow the pick.
- Under a location the scanned Venice court map is NOT mounted (its palms and walls are baked into the GLB); the spec's
  own court, markings and hoop stand, at the same rim position. Venice with no pick keeps the map.
- Measured: Venice with no pick renders as before (dunk 60 fps, 31 draws, 0 errors). Blossom Park: dunk 60 fps, 81 draws;
  ones 60 fps, 63 draws; threes 60 fps; 0 errors everywhere. Texture footprint equal to Venice on both tiers (197.6 MB
  desktop, 93.6 MB mobile — the backdrop swaps one baked sky for another, the petal sprite is 16 px, the trees are meshes).
- Two passes on the trees: the first ring stood outside the dunk camera's 0.9 rad cone (invisible); the second read as
  white cloud under the grade and the location's fog — now deeper pinks, smaller and more heads, fog 0.0022.
- Orbit, Canopy Court and Night Rooftop are authored as environments but `ready: false` (hidden from the picker) until
  their decoration passes land.
- **Orbit landed (2026-09-05)**: a starfield painted on the inside of a 380 m sphere (inside the venue's own 400 m sky,
  which is opaque — a 900 m dome was hidden behind it), a planet of 80 m rising over the horizon behind the hoop with a
  procedural blue-white marble and a dark terminator, slow star drift; no backdrop, no fog. dunk 60 fps / 30 draws, ones
  60 fps / 31 draws, 0 errors; texture footprint BELOW Venice (176.7 MB desktop, 72.6 MB mobile — no baked sky image).
- **Canopy Court landed (2026-09-05)**: deep green-gold dusk; the same stylised trees as Blossom Park in deep greens, one
  size up, with three giants behind the wall; Kenney undergrowth (bushes, grass) from prop set `canopy-court`; a painted
  mural wall behind the far crowd tier (a Meshy mural can replace its texture); a leaf-pattern spotlight projection over
  the court and warm motes. dunk 60 fps / ~99 draws, 0 errors. The Kenney trees themselves read as green gems at court
  scale and were dropped in favour of the procedural ones.
- **Night Rooftop landed (2026-09-05)**: the baked `neon` backdrop turned out to be a daytime beach scene, so the skyline is
  geometry — 44 dark towers with lit-window textures ringing the roof at 55–115 m, taller behind the hoop; a roof slab the
  court sits on; the suburban kit's parapet and planters (prop set `night-rooftop`); string lights on posts down both
  sides with warm pools under them. dunk 60 fps / 41–60 draws, 0 errors.
- All four locations are `ready` and on the picker. Venice stays the default.
- **Acceptance sweep (2026-09-05)**: dunk, ones and threes captured at every location — 0 errors, 60 fps everywhere.
  Mobile-tier texture footprint on dunk: Venice 93.6 MB · Blossom Park 93.6 · Orbit 72.6 · Canopy Court 69.6 · Night
  Rooftop 69.0 (the three without a baked sky image sit below Venice). The pick probe passes on the play route.

## Owner pass on the courts (2026-09-05, 14:00–15:00)
- "That black bar needs to go": the `crowdTier` props are removed from all three basketball specs (Venice included).
- "That mural needs to go": Canopy Court's painted wall is removed; its trees carry the back line.
- "The court should look like the Luma scan": attempted — the rebuilt `venice-blue-court.glb` (other writer, 14:11)
  renders no visible court on its own under any lighting (proved by mutating fog, sun, image light and unlit on the live
  scene); under Venice the court now seen is the other writer's Meshy court, mounted by their look pass, which also forces
  Venice's golden sky and palms. So: their look pass steps aside under a non-Venice location (a two-line guard at its two
  call sites), and a location stands on the spec's procedural court at the same rim until their pipeline exposes a
  court-only mount. The clip-plane experiment is removed.
- Athletes: the rebuilt `elijah-hero.glb` and new `elijah-rival.glb` (other writer, 14:11–14:14) rendered headless and
  distorted; the previous hero bytes are restored from 44e2646 and mirrored to the rival until the rebuild is right.

## Round two (2026-09-05, owner multiple choice)
- The red hoop banner is gone from the dunk court (Venice and every location); the backboard stands alone.
- Desktop skips the controller lobby: on the play routes the lobby is a tappable badge until a phone connects.
- The slalom's Kenney trees were teal by palette; `PropPlacement.tint` multiplies a kit material (tinted clone, cached per
  material and tint) and the slope's trees take a green. The Kenney tree is one material, so its trunk takes the tint too.
- Still open under a location: the scanned court. The rebuilt raw scan was never baked (`scripts/map/pipeline.mts`), and
  `Mesh_0` in the baked `venice-blue-court.glb` is the whole map; the live test showed it invisible under a location.

## Three more courts (2026-12-27; owner decision cards 2026-12-26/27)

The owner picked three more places to play: "A rec gym", "An outdoor car-park court with a hoop on a vehicle", "A night
event court". They are court LOCATIONS like the four above: the environment half swapped under the same court, so 1v1,
3v3, 3-Point, Dunk and the Dunk Duel all get them with no mode code. The sets are built in code
(`lib/babylon/nexus/courtSets.ts`); nothing is downloaded and no file is added. The reference was the feel of the owner's
own clips, described in words. Nothing in them is copied: no name, logo, livery or sign.

### Plan (written before the build)

| | Rec Gym (`recgym`) | Lot Court (`lot`) | Night Run (`nightrun`) |
|---|---|---|---|
| Kit of parts | Four pale walls and a ceiling; blue pads on the wall behind the basket; double doors with a lit green bar; a running-track balcony with a rail along two walls; roof steel and rows of white light panels; a scoreboard cabinet showing zeros (no words); plain pennants; two side baskets folded to the wall; a bench and a ball cart; a blond wood floor with dark lines and the lights' glare | A car park to the horizon with painted bays; an original flat-nosed shuttle parked tail to the court (teal over cream, a coral band), an awning, a roof rack with two loudspeakers; a steel rig off its tail round the hoop's post; ten palms; shop fronts with awnings and no signs; six parked cars; lot lamps; a pop-up tent; cones; an asphalt court with white lines | A dark hall; green and purple light tubes on the walls and round the top; four light boxes with invented abstract marks (bars, a diamond, a chevron: no words, nobody's logo); cloth banners; a truss with lamps over the court; the court's edge in light; speaker stacks and a booth; a glossy dark floor with pale lines |
| Light rig (`COURT_HOURS`) | Flat and white from overhead: key `#fff3df` 2.4, fill 0.8, exposure 1.12, contrast 1.22. No dusk (indoors) | Daylight: key `#fff0d2` 3.0, sky fill `#bcd8f5` 0.7, exposure 1.12, contrast 1.28, a sun disc and clouds, a short dusk | A floodlit court in a dark room: key `#ece2ff` 2.7 from the truss, fill 0.34, exposure 1.36, contrast 1.4, a green rim light. No dusk |
| Crowd | Players waiting: seated on the bench, three on their feet by the doors. 11 (5 on a phone) | Ringed round the lines, two rows, 2.6 m off. 26 (10 on a phone) | Packed to the lines, three rows, 1.15 m off, about half holding a lit phone up. 44 (14 on a phone) |
| Sound bed (`COURT_BEDS`) | Room hum 0.5 | Wind 0.5, birds 0.4, a little hum 0.25; the crowd cue trimmed to 0.35 outdoors | Hum 0.9 |
| Music (`COURT_STYLES`) | 90 bpm, organ | 94 bpm, electric piano | 102 bpm, minor, glass |
| MC | Uncle June, borrowed | Uncle June, borrowed | Velvet, borrowed |
| Budget | One lit draw, one unlit draw and one draw of contact shadows for the whole set, plus one draw a crowd body (two bodies on a phone, the two the sideline watchers already wear), plus one for the phones at the night court. No texture: the floor is repainted in the texture the court already has |

Rules the build keeps:

- **The people never stand where play is.** `ringSpots` keeps everyone off the court and its apron, out from behind the
  backboard, off the sideline watchers' spots and off the camera's own sideline past the first few metres
  (`courtSets.test.ts`).
- **No referee.** The reference gym has one. The crowd bodies cannot be re-dressed in stripes without a new texture, and a
  referee who does not referee is set dressing in the way of play, so he is left out. Reported, not hidden.
- **The phones are torches, not flashes.** Each light drifts between 78% and 100% over 3.2 to 6.4 seconds on its own
  phase and never goes out, so nothing on screen flashes (the repo's rule is no more than 3 flashes a second,
  `dance/beatBus.ts`; these make none). With reduced motion they do not change at all. They are repainted five times a
  second, not every frame.
- **The night court is not black.** The play surface is floodlit and the floor is a dark blue-grey, not black, so the
  ball and the lines read and the black-screen check (`RenderWatchdog`, luma 8 of 255) is not near. The court does not
  declare `darkBackdrop`; only Orbit does.
- **The vehicle is an original.** Teal, cream and coral, a shape of its own, no name, no logo. A named-partner skin is a
  DATA slot (`LOT_PARTNER_SKIN`: a name and three colours, no logo art) that ships EMPTY behind a switch that ships OFF
  (`court.lotPartnerSkin`, 0). With the switch on and the slot empty nothing changes. The owner fills the slot and turns
  the switch on once the partner's written consent is on file (`docs/OWNER-DECISIONS.md`, "Footage, signature moves,
  courts and 5-on-5 style").
- **A borrowed MC does not name its home.** None of the three has an MC script or voice bank yet. Each borrows one, and
  `audio/mic/guestCourt.ts` drops that MC's lines that name its own court (Uncle June keeps 319 of 387 lines away from
  home, Velvet 329; Boardwalk would keep 183, so he is not the one borrowed). A moment whose every line names the place,
  the welcome among them, is not said there. In the car park, lines about the night are dropped too.

Switches (`lib/feel-panel/knobs.ts`, group "Courts · three more"): `court.recGym`, `court.lotCourt`, `court.nightRun`
(each 1: on the picker), `court.setPeople` (1), `court.phoneLights` (1), `court.lotPartnerSkin` (0).

### Measured (2026-12-27, the grade rig's static page, SwiftShader; nothing here was seen on a real phone)

**Phone budget** (`scripts/probes/_perf-sweep.mts`, 390x844, mobile tier, `?perf=off`, RASTER=4, SEED=7, 6 s of play; worst
frame). The budget rows are `lib/babylon/config/mobileBudget.json`, measured at Venice. Venice was run again the same day as
the control.

| Mode | Court | Draws | Active meshes | Texture MB (GPU) | Budget (draws / meshes / MB) |
|---|---|---|---|---|---|
| 1v1 | Venice (control) | 88 | 47 | 136 | 126 / 69 / 156 |
| 1v1 | Rec Gym | 64 | 23 | 60 | 126 / 69 / 156 |
| 1v1 | Lot Court | 66 | 25 | 61 | 126 / 69 / 156 |
| 1v1 | Night Run | 70 | 27 | 60 | 126 / 69 / 156 |
| 3v3 | Venice (control) | 186 | 72 | 172 | 208 / 98 / 174 |
| 3v3 | Rec Gym | 166 | 48 | 100 | 208 / 98 / 174 |
| 3v3 | Lot Court | 166 | 48 | 100 | 208 / 98 / 174 |
| 3v3 | Night Run | 167 | 49 | 100 | 208 / 98 / 174 |
| Dunk | Rec Gym | 53 | 28 | 87 | 155 / 81 / 220 |
| Dunk | Lot Court | 55 | 29 | 87 | 155 / 81 / 220 |
| Dunk | Night Run | 56 | 30 | 87 | 155 / 81 / 220 |
| Dunk Duel | Rec Gym | 69 | 34 | 64 | 172 / 100 / 219 |
| Dunk Duel | Lot Court | 70 | 35 | 64 | 172 / 100 / 219 |
| Dunk Duel | Night Run | 70 | 35 | 64 | 172 / 100 / 219 |
| 3-Point | Rec Gym | 122 | 46 | 107 | 264 / 103 / 173 |
| 3-Point | Lot Court | 127 | 50 | 107 | 264 / 103 / 173 |
| 3-Point | Night Run | 125 | 49 | 107 | 264 / 103 / 173 |

Every row is under its mode's budget, and in 1v1 and 3v3 under Venice run the same day: a location drops the scanned
boardwalk, and a whole set is three draws. Venice was the control for 1v1 and 3v3 only.
`mobileBudget.json` is not changed: it stays Venice's row.

**Sideways too** (2026-12-29, at `a2221eedf`, the same probe and settings, 390x844 / 844x390; worst frame of 6 s). The control is
Venice; its numbers are a little under the table above (86 against 88, 180 against 186), as are the three courts' upright ones: the
tree has moved since 2026-12-27 and this is one run, so read the two tables apart.

| Mode | Court | Draws upright / sideways | Active meshes | Texture MB (GPU) | Budget (draws / meshes / MB) |
|---|---|---|---|---|---|
| 1v1 | Venice (control) | 86 / 97 | 45 / 53 | 136 / 136 | 126 / 69 / 156 |
| 1v1 | Rec Gym | 63 / 67 | 22 / 26 | 60 / 60 | 126 / 69 / 156 |
| 1v1 | Lot Court | 65 / 67 | 24 / 26 | 61 / 61 | 126 / 69 / 156 |
| 1v1 | Night Run | 68 / 68 | 27 / 27 | 60 / 60 | 126 / 69 / 156 |
| 3v3 | Venice (control) | 180 / 187 | 69 / 73 | 172 / 172 | 208 / 98 / 174 |
| 3v3 | Rec Gym | 163 / 166 | 45 / 48 | 100 / 100 | 208 / 98 / 174 |
| 3v3 | Lot Court | 165 / 166 | 47 / 48 | 100 / 100 | 208 / 98 / 174 |
| 3v3 | Night Run | 166 / 167 | 48 / 49 | 100 / 100 | 208 / 98 / 174 |

Every row is under its budget sideways as well. The real WebGL draws of the same frames (`scripts/probes/phone-cloth/cloth.mts`, which
counts a few more than this probe's counter) are in `docs/FEEL-PANEL.md`, "phone-cloth", and are what `courtPhoneSet.test.ts` holds.
There is no 5-on-5 mode in the registry to count.

**Black-screen check** (`RenderWatchdog`, black is luma 8 or less of 255, three strikes). The Night Run's lowest reading by
the game's own watchdog was 40.8 (3v3, phone landscape, the opening fly-in); in play 50 to 68 on a phone, 52 to 54 on a
desktop. No strike on any load. The threshold and the `darkBackdrop` list are not changed.

**HUD over the court** (`scripts/probes/courts-three/hud.mts`: the kit's own sum, the HUD plate over the brightest 32-px
cell under where the HUD sits; the kit is not edited). AA is 4.5, large text 3.

| Court sample | text | you / them | score | faint text | heat | danger | power |
|---|---|---|---|---|---|---|---|
| Venice sunlit sand (the kit test's control) | 8.8 | 6.3 | 6.9 | 4.5 | 3.7 | 2.7 | 2.4 |
| Rec Gym floor `rgb(234,222,197)` | 7.2 | 5.1 | 5.6 | **3.9** | 3.0 | **2.2** | **2.0** |
| Lot Court brightest `rgb(217,195,160)` | 8.2 | 5.9 | 6.4 | **4.3** | 3.5 | **2.5** | **2.3** |
| Night Run brightest `rgb(211,185,153)` | 8.7 | 6.2 | 6.7 | 4.5 | 3.6 | **2.7** | **2.4** |

FINDING, not fixed here: the hard case is the Rec Gym, not the car park. Its pale floor is brighter than Venice's sunlit
sand, so on the plate the faint text step falls to 3.9 (under AA for small text), heat to 3.0 and the two tones the kit
test already lists as under 3:1 over a bright court (danger, power) fall further, to 2.2 and 2.0. Body text and the side
colours pass everywhere. The fix is the kit's (a darker plate) or a darker gym floor; neither is done.

**Pictures** (`scripts/probes/courts-three/shots.mts`): 1v1 and 3v3 at 390x844, 844x390 and 1440x900, at the tip, in play
and from a low camera at the rim; Dunk on a phone. What they show, honestly:

- Rec Gym: reads as a gym. Pads, balcony, scoreboard, folded side baskets and the bench are all there. No referee. The
  floor is pale, flat boards with a soft sheen, not a deep glossy glare. On a phone five people sit and stand; it is quiet.
- Lot Court: the vehicle and the hoop on its rig read at once, with palms, shop fronts and sky from the low camera. From
  the game's high camera the frame is mostly grey ground: it reads as an overcast car park more than hard sunlight (mean
  luminance 0.16 to 0.24). The hoop is the game's own pole hoop standing inside the rig; its pole still reaches the ground.
  On a computer the floor mirror of 1v1 and 3v3 (`look.glossyCourtOnes`, `scene/GlossyFloor.ts`) was laid on the blacktop: a wet blue
  looking-glass in a dry grey lot. Since 2026-12-29 the set marks its ground as rough (`MATTE_FLOOR_KEY`) and it takes neither the mirror
  nor the clear coat; phones never had either.
- Night Run: dark room, green and purple tubes, lit truss, glossy dark floor with bright lines. On a desktop the crowd is
  three rows deep at the lines with 18 phone lights. On a phone it is 14 people and 3 phone lights: a thin ring, not a
  packed one. The lights are dots beside heads; nobody's arm is raised. In 3v3 the opening fly-in looks down through the
  truss, which crosses the frame for a second.
- All three: the crowd bodies are the game's five (two on a phone), so the same person repeats.
