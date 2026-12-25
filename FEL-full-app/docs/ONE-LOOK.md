# One look for every mode (lane/one-look, 2026-12-24)

The owner: "The game doesn't look high quality, mainly the models", then "What about a bigger uniform fix that'll raise the overall
quality", then "I say yes" to taking it to the other modes. This is the audit, the standard, the proof on three modes and the rollout list.

**Where it stands.** `look.oneLook` ships at **1** and reaches **tennis, football, golf, 1v1, 3v3, 3-Point, Tie Break, Home Run Derby, Baseball,
Penalty and Sprint**. At 0 they are all as they were. Before and after, same frozen moment: `docs/one-look/first-three.jpg`,
`docs/one-look/batch-1.jpg` and `docs/one-look/batch-2.jpg`.

## The standard

A mode meets it when a frozen frame has all five:

1. **Light and shadow.** A main light with a direction, a softer fill of the opposite temperature, and everything that stands on the ground has
   a shadow under it, on a phone too.
2. **The sky fits the place.** An outdoor place never has a hall or another season behind it, and its hour is the light's hour.
3. **No plain surface.** Nothing large is one flat colour or a blank board.
4. **The crowd is people.** Different clothes and skin, seated or standing on something, lit like the rest.
5. **One colour family.** Growing things are natural greens, the shade is cool and the light warm. Strong colours belong to the players, the
   ball, the marks and the place's own name (Red Clay stays red).

It lives in shared code: `lib/babylon/scene/oneLook.ts` (who takes it, light by hour), `oneLookSky.ts` (a sky and horizon drawn on the dome that
is already there), `oneLookSurfaces.ts` (grain and relief by world position, contact shadows on phones, readable boards, clear glass, land past
the venue, finished paint for glowing parts), `lib/babylon/visual/oneLookCrowd.ts` (the painted crowd). No new pass, no new light, no new
mesh but the shared contact-shadow disc, no new file in the app.

**The check.** `scripts/probes/one-look/shots.mts` takes a frozen frame and writes what is in it; `check.mts` fails it for a large plain
surface, a sky of the wrong kind, a missing shadow, or a mode outside the standard. `scripts/one-look-check-tests.ts` runs it in the suite. Known
bad: tennis, golf, football, Home Run Derby and Free Run before the look fail. Known good: the Dunk, the Dunk Duel and the tennis and
football after-frames pass.

## The audit

One frame a mode at the phone's own resolution, upright, 5 seconds into play: `docs/one-look/audit.jpg`. Worst first. "Plain" is the share of
the picture that is one flat colour. "–" means the frame has none of it.

| Mode | Light, shadow | Sky | No plain surface | Crowd | Colour | What is wrong | What is already good |
|---|---|---|---|---|---|---|---|
| Free Run | part | part | **bad** (54 %, 73 % on desktop) | – | **bad** | Blue and purple boxes with no material at all | The route reads clearly |
| Surf | part | **bad** | **bad** (62 to 72 %) | – | **bad** | Blurry yellow sky over flat cyan water | The surfer stands out |
| Tennis | part | **bad** | **bad** (blank white boards) | **bad** | part | A hall's roof behind an outdoor court, milky glass over the play | Court lines |
| Tie Break | part | **bad** | **bad** | **bad** | part | The same scene as tennis | Court lines |
| Golf | part | **bad** | **bad** (6 % upright, 31 % on desktop) | – | **bad** | Autumn photo behind a midday course, mint trees, blank signs | Space, the lighthouse |
| Home Run Derby | part | **bad** | **bad** (16 to 18 %) | part | part | Hall roof over a park, muddy field, one flat green wall | Targets read well |
| Baseball | part | **bad** | part | part | part | As the Derby | Mound and batter |
| Big Air | **bad** | part | **bad** (54 %) | – | part | Snow burnt to blank white, mint cone trees | The mountain fits |
| Football | part | **bad** | part | **bad** | part | Hall behind an open night stadium, pegs for a crowd, a bush over the sign | Field marks, the stadium's shape |
| Penalty | part | **bad** | part | **bad** | part | Hall roof over an outdoor pitch | Goal and net |
| Dance | part | **bad** | **bad** (20 %) | part | good | A blank pale strip above the stage, one flat magenta stage front | The light wall |
| Sprint | part | **bad** | part | **bad** | good | Blurry neon photo behind a track, blocks for a crowd | The track itself |
| Showdown | part | **bad** | good | – | good | Blurry dark-red photo | Floor and walls |
| Weapon Combat | good | **bad** | good | – | part | A photo so enlarged that its pixels show | Floor, fighters |
| Karate (horde) | good | part | part | – | part | Blurry sunset photo, a glowing purple edge | Stone, warm light |
| Court Carnival | part | part | part | – | part | Large plain yellow floor, blank window panels | Two clear people |
| Volleyball | good | not in frame | part (11 %) | **bad** | good | Everyone in three shirts | Warm sand |
| Velocity Kart | good | part | part | – | good | Plain dark wall and flat pink sky | Road, kart |
| 3v3 | part | not in frame | good | – | good | At sunset, players come out flat, dark and brown | Court, beach |
| 1v1 | part | not in frame | good | – | good | The same: close up, a white kit reads grey and most of a face is dark | Court, beach |
| 3-Point | part | good | good | – | good | The same dark faces | Sunset, palms, court |
| Duel | good | good | part | – | good | Large plain blue floor | Night light, sign |
| Aero Aces | part | – | good | – | good | Little depth in the canyon wall | Planes |
| Who Scene It | – | – | good | – | – | The scene is only the floor behind the quiz's cards | – |
| Dunk, Dunk Duel, Skateboarding, Karate Versus | good | part (one flat beige) | good (Karate Versus reads 26 %, partly pools of lamp light) | part (Dunk: three shirts) | good | FEL Look, first wave: signed off, not touched here | Light, court, palms |
| Snowboard Slalom | good | good | good | – | good | – | Snow, trees and mountain belong together |
| Brain Brawl | good | good | good | – | good | – | One clear stage |

Not covered: Battle Royale and the Adventure yard are being built in other lanes, and the Physics Arena is out of bounds. On desktop only
nine modes were photographed: tennis, Tie Break, golf, football, Sprint, Free Run, Skateboarding, Karate Versus and 1v1. The other 21 (3v3's shot
ran out of time) are photographed when their batch starts, so their rows are about the phone only.

## The first three

| | What changed | Still not right |
|---|---|---|
| **Tennis** | A park with trees and grass behind the court, readable boards, clear glass, spectators in different clothes, court grain. Clay stays red, with desert sand and scrub round it; The Lawn stays green. | The glass band still shows faintly (it is the game's own wall). The player is small and far off in many moments. |
| **Football** | Night sky over a full stand, the sign is clear of the bush, grass in place of flat green, players brighter against it. | Three round tree tops still show over the stand. The runner's kit and body are the old model. |
| **Golf** | Midday sky with clouds, sea and hills, natural greens, readable signs; the rings, springboard and turbine have a finished paint. | The trees are simple shapes with a leaf picture on them: they need real models. |

Each was looked at on a phone upright, a phone sideways and a desktop, and on tennis clay and The Lawn, golf Desert and Alpine Dawn (now under mountains), football
Beach Bowl and Dome Night. The ball, lines, rings and players are at least as easy to see in every one.

**The phone rows for draws, meshes, bodies and texture hold**, upright and sideways, measured as the rows were (seed 7), look off then on. No
row was raised. The particle row is over in football and golf with or without the look; see under the table.

| | Draws | Meshes | Bodies | Texture MB | Row (draws / meshes / bodies / MB) |
|---|---|---|---|---|---|
| Tennis upright | 70 → 70 | 26 → 26 | 2 → 2 | 58 → 61 | 138 / 59 / 3 / 170 |
| Tennis sideways | 74 → 75 | 28 → 28 | 2 → 2 | 58 → 61 | the same |
| Football upright | 160 → 165 | 44 → 44 | 6 → 6 | 137 → 139 | 221 / 62 / 8 / 232 |
| Football sideways | 207 → 190 | 53 → 50 | 6 → 6 | 137 → 139 | the same |
| Golf upright | 93 → 92 | 66 → 65 | 5 → 5 | 103 → 105 | 192 / 93 / 14 / 183 |
| Golf sideways | 107 → 107 | 71 → 71 | 5 → 5 | 103 → 105 | the same |

The numbers above are the typical frame. The busiest frame is under its row too, but football sideways is close: 212 → 219 draws against 221.
Golf upright comes from short runs (78 and 151 frames); a full run with the look on read 87 draws, 117 at its busiest.

Football shows 97 to 136 live particles against a row of 12, and golf up to 10 against 0, with the look off as well as on: the known cuts that
wait for the owner (`perf.footballPhoneFx`, `perf.golfPhoneFx` and their family). The look adds none.

**At 0 nothing moves.** The build from before this lane against this one with the look off, same frozen frame, for the Dunk, the Dunk Duel,
Skateboarding, Karate Versus, 3-Point, the Derby and Surf. Draws, meshes, texture and camera are the same. The only pixels that differ are on
moving bodies, drifting cloud and one late-lit hoop, and two runs of one and the same build differ there too. The four first-wave modes are
also shut out in code, with a test: no value of the knob reaches them.

## Batch 1: the sunset courts (1v1, 3v3, 3-Point)

They already have real scenery and a pink sky the owner likes, so nothing from the first three's skies is used here.

- **Kept:** the sunset, its grade and its glow. The other court places (rooftop, garden, canopy, orbit) keep their own light, air and ground, and
  only gain grain and contact shadows.
- **Changed on the Venice court:** a lower, warmer sun with longer shadows; a fill in the sky's own rose; grain on court, walks and sand; a contact
  shadow under everything that stands on the ground; the night-blue air that turned far sand and palms purple is now the colour of the horizon; the sea
  is teal where it was a near-black band; the seated crowd wears more than three shirts.
- **Still not right:** dark specks and a small tear at the jersey's hem, and simple eyes at a distance. Those are the player's model.

### Two changes that reach further than these modes

- **The jerseys were lit inside out.** The basketball and football jerseys that are added at load (since 2026-11-18) missed the setting that says which side of
  the cloth is outside. They were dark in the sun and burnt to white with the sun behind, with no folds and a halo at the hem. Fixed in
  `core/kitGarmentSet.ts`, with a test. It shows in every mode that wears them: the hoops modes, the Dunk, the Dunk Duel, football and the Carnival's
  host. The Physics Arena keeps its old picture.
- **A guest's default colours.** In football, the Dunk Duel and the Carnival a guest wore the cloth's own charcoal, on the shorts too. Lit wrong it
  looked silver; lit rightly it was grey on grey. A guest now wears the player's own default pair, cyan over navy, in the Dunk Duel and the Carnival,
  and pale ice over navy in football, against the red rivals and the green field (`sportKitDefaults.GUEST_COLOURS`). A colour a player chose is never
  changed, with a test.

### The players' light

`look.bodyFormLight` goes 0.3 → **0.6** in every mode (the owner, 2026-12-24); the Physics Arena keeps 0.3. The two were compared at one frozen moment, phone
upright, in 1v1, 3v3, 3-Point, the Dunk, the Dunk Duel, Skateboarding, Karate Versus, football, the Slalom, Showdown, Karate (horde) and Volleyball: clearer
faces, cloth keeps its folds, colours stay as far apart, and no mode looks worse. Pictures: `docs/one-look/body-light.jpg`.

A separate light from the camera's side was built and measured first. Folded into the body fill it cost nothing, but 0.6 gives nearly the same picture, so it
was taken out again.

**The phone rows hold, none was raised.** The busiest frame of a run on the merged tree, seed 7, against its row (draws / meshes / bodies / texture MB):

| | Upright | Sideways | Row |
|---|---|---|---|
| 1v1 | 86 / 45 / 4 / 136 | 98 / 53 / 4 / 136 | 126 / 69 / 5 / 156 |
| 3v3 | 186 / 72 / 8 / 172 | 187 / 73 / 8 / 172 | 208 / 98 / 10 / 174 |
| 3-Point | 155 / 68 / 8 / 164 | 235 / 96 / 8 / 164 | 264 / 103 / 10 / 173 |
| Football | 177 / 51 / 6 / 139 | 219 / 56 / 6 / 139 | 221 / 62 / 8 / 232 |
| Dunk | 97 / 51 / 7 / 203 | 151 / 65 / 7 / 203 | 155 / 81 / 9 / 220 |

3v3 has little room left: 2 MB, and 7 draws in its busiest run (201 sideways). The look costs it about 2 MB and no draws. No particles in the three courts; football's stay over their row, as before.

0.6 costs no more than 0.3: the same light and the same image light, both stronger. Time to draw one frozen frame, 0.3 then 0.6, on the test machine's software renderer:
1v1 1054 and 1053 ms, the Dunk 919 and 978, football 975 and 1002 (five draws each; its close-up 1141 and 1130). The differences are inside the noise.

**A fault in the frozen pictures, fixed.** The first close-ups showed players sunk into the floor. The game never does that: the lowest foot in 5 seconds of play was
8 cm under the floor, for one frame. Every extra picture bent the joints again on top of the last pose. The probe now holds the played pose.

## Batch 2: Tie Break, Home Run Derby, Baseball, Penalty, Sprint

The hall roof, the blurred photo, the pegs for a crowd and the milky glass go the way they went in the first three. What these five needed besides
(`scene/oneLookField.ts`, `scene/oneLookSurfaces.ts`):

- **The ballpark's field.** The muddy field was not a colour. Both ballpark modes stand in one scanned park whose grass is a smear of olive and
  orange, and it slopes: 0.8 m low behind the plate, 1 m high at the wall. It covered the diamond the mode already paints, and the pitcher and
  fielders stood in it to the shin. The scan's field now goes under the floor and its stands stay, so the painted diamond shows: base paths, foul
  lines, batter's boxes, the mound. Picture only: the ball, the bases and the wall are where they were.
- **The outfield wall** is padded, with a seam round each pad. The Derby's video board stands on two legs instead of floating in the sky.
- **Penalty** drops the old small stadium scan (grey rubble behind the glass, draped sheets beside the goal), which was still drawn after the real
  bowl came, and the bowl's own grass, which burned lime under the lamps. The ball, the keeper, the kicker and the camera
  stand in the same spots in the before and after frames.
- **The net** in Tie Break and tennis is cords under a white tape, not a sheet of milky glass.
- **Signs by day** keep their words bright on a dark face, and a painted crowd in the sun is no longer greyed out. Both also reach the first six.

**The phone rows, none raised.** The busiest frame of a run, seed 7, against its row (draws / meshes / bodies / texture MB / particles):

| | Upright | Sideways | Row |
|---|---|---|---|
| Tie Break | 78 / 23 / 2 / 59 / 10 | 83 / 24 / 2 / 59 / 10 | 138 / 59 / 3 / 170 / 36 |
| Home Run Derby | 122 / 43 / 10 / 153 / 0 | 206 / 108 / 10 / 153 / 0 | 344 / 123 / 12 / 177 / 0 |
| Baseball | 105 / 25 / 2 / 103 / 0 | 120 / 36 / 2 / 103 / 0 | 214 / 93 / 3 / 117 / 0 |
| Penalty | 77 / 29 / 2 / 73 / 32 | 75 / 33 / 2 / 72 / 32 | 98 / 44 / 3 / 84 / 47 |
| Sprint | 72 / 35 / 2 / 55 / 0 | 77 / 34 / 2 / 55 / 0 | 107 / 45 / 3 / 64 / 39 |
| Tennis (its net changed) | 93 / 31 / 2 / 61 / 0 | 99 / 32 / 2 / 61 / 0 | 138 / 59 / 3 / 170 / 36 |

One Tie Break run, taken while four jobs shared the machine, peaked at 38 particles upright and 33 sideways. Run again side by side on the same tree, it is
10 with the look off and 10 with it on, both ways up: the look adds none. `assumption:` the 38 was a hit's sparks caught in a run of slow frames.

**Still not right:** the ballpark's stands and Penalty's right-hand stand are melted scans, the phone's crowd is flat cut-outs, Sprint's starter is a block
figure, and the Derby's bat streak is a wide milky sheet at the start of a swing (as before, not the look's).

## Boards: our own names only

The owner's rule is no ads inside the app. The boards round the tennis and Tie Break court and the banners in the volleyball gym named made-up
sponsors, and some may be real companies. Replaced with the look on or off, with a test: NEXUS ENERGY → NEXUS, AEROLITE → VELOCITY KART,
ORBIT TV → FINAL EVOLUTION LAB, KINETIC → FEL, VOLT → FREE RUN; in the gym, NEXUS ENERGY → NEXUS, ORBIT TV → FEL SPORTS, KINETIC → FEL,
AEROLITE → FINAL EVOLUTION LAB. FEL SPORTS, FEL VOLLEY and COURT SERIES stay.

Every other painted sign in the venues was read. They say our own name, a mode, a score or a plain word (HOTEL, TACOS, SURF & SKATE).
Answered by the owner on 2026-12-24 (docs/OWNER-DECISIONS.md): the graffiti tag Z-BOYS, a real skate team, reads **FEL CREW** now (`visual/PlacePack.ts`; it is
narrower than DOGTOWN, the widest tag already there). **HOOPBUS stays**, on the ball skin and the bus: the owner has permission to use the name.
DOGTOWN, an old name for that part of Venice, was not asked about and stays.

## The rollout, in batches

Each batch: photograph on phone and desktop, fix what its row above says, same bar as the first three, then join the list.

1. ~~**1v1, 3v3, 3-Point.**~~ On since 2026-12-24: see "Batch 1" above.
2. ~~**Tie Break, Home Run Derby, Baseball, Penalty, Sprint.**~~ On since 2026-12-24: see "Batch 2" above.
3. **Free Run, Surf, Big Air.** The worst frames and the largest gain, but the shared code alone is not enough: Free Run's boxes need to become
   buildings, Surf a real water surface, Big Air snow with shape and real trees.
4. **Volleyball, Karate, Weapon Combat, Showdown, Duel.** A sky or backdrop that is not an enlarged photo; more shirts in Volleyball's crowd.
5. **Dance, Court Carnival, Velocity Kart, Who Scene It.** Stage front, floor and walls; then a check only for Snowboard Slalom and Brain Brawl.
6. **After their lanes land:** Aero Aces, Battle Royale, the Adventure yard.

**Needs real art, not code:** trees and bushes (golf, football, Big Air), Free Run's rooftops, the fight backdrops, and the seated crowd close to
the camera. The players are the largest part of "mainly the models": they are the other lane's work, and the light here is made to suit them.

## Found on the way (not changed outside the look)

- **Two marks in `body-light.jpg`, looked into (batch 2).** The green spikes behind Volleyball's player are a beach palm standing behind him. The ragged bites in the
  Slalom player's hair were the picture tool's: it moved the clock on by 300 s in one step, the Slalom moved its rider by all of it, and 11 km from the
  start positions are too coarse to keep hair in front of skin. At a normal spot the hair is whole. The tool no longer does that. His sweater's jagged
  collar and hem are real: they are the garment's model.
- **A long frame in the Slalom.** The same step shows that the mode has no limit on one frame's time. `assumption:` a player who comes back to a sleeping
  tab in the middle of a run could be thrown far down the hill; not tried on a device, not changed here.

- About twenty files draw a sign with a white glow added over its picture, so it shows as a blank white board. The look fixes it where it is on.
- The painted walls of a stadium face outward, so the lamps never lit them. Fixed where the look is on.
- The baked palm's middle file has no leaf picture; outside the Venice courts its leaves are blank white. Fixed where the look is on.
