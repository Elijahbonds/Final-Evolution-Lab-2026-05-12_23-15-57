# The builder to the bar (`lane/builder-bar`, 2026-12-25)

Owner, 2026-12-24: "make sure the builder for the features, face, skin, tattoos etc meet the bar." The bar: a player can make themself, or anyone, and be
proud of it. Everything new sits behind `art.builderBar` (0 = the builder as it was; `?art.builderBar=1` on the Closet's address).

## The score of the builder as it was

Read off pictures of the real page, phone (390 x 844) and desktop, by the maker. These are the maker's own scores, for deciding what to work on; they are
not a vote. 10: nothing to point at. 7: good. 5: works, and looks it. 3: the first thing you would complain about.

| Screen | Phone | Desktop | Where it loses |
|---|---|---|---|
| Camera | 2 | 3 | The Face tab opens on the back of a turning head, from chest distance |
| Light | 2 | 2 | **A fault**: the main light shines on his back. The face is lit by the cool rim alone, dim and yellow-grey |
| Face | 3 | 3 | One person with seven sliders. Eye shapes, mouths, noses and four of six brows do nothing. All sliders at full: two horns on the skull |
| Skin | 4 | 4 | Twelve tones, no undertone; every tone is pulled toward the skin picture's own. No freckle, mole, scar, line or patch of vitiligo |
| Eyes | 6 | 6 | Colour, size, pupil all work. Left as they are |
| Brows | 3 | 3 | One of the five choices beside the plain brow works |
| Hair | 6 | 6 | Many shapes; plastic up close (the finished body's own hair is the answer) |
| Beard | 4 | 4 | Reads as clay, stands off the lip |
| Tattoos and marks | 3 | 3 | Flat stickers: cut at the shoulder and the elbow, squeezed up to ten-fold on the forearm, no design set |
| Body | 5 | 5 | Good ranges; the shirt's edges are torn (the finished body's uniform is the answer) |
| Clothes | 5 | 5 | A lot to pick; same torn edges |
| Speed | 5 | 6 | Fine once it is up |
| Undo | 7 | 7 | Always on the stage, and it names the step. The jersey's number and name are not on it |
| One hand on a phone | 2 | - | Two paragraphs, five characters, a share code and a publish button come before the first control; eight buttons crowd the character |

## What is new

**Stage.** The main light is on the face, the rim and the colour behind him. The Face tab opens on the face, from the front, still. A tattoo's place fills the
frame and turns to the camera. On a phone the shots are down the left edge, the tools down the right, the character clear between them. The tabs come first; the
characters, sharing and the privacy choices follow the editor, all still there, with a "My characters" chip that goes to them.

**Faces** (`lib/creator/look/faces.ts`). Sixteen starting faces (adults, many ancestries, called by what the face is like and never by where it is from), a mix
toward any of them, and the sliders grouped by the part they move. A slider never makes a monster: shapes that push the same bone share a limit, and the one in hand
wins. The faces are written by shape NAME: today's body has seven of the names, the finished bodies all of them (docs/CAST-ONE.md).

**Skin** (`lib/creator/look/skin.ts`, `lib/babylon/creator/paint/skinMarks.ts`). Twelve depths in three undertones, matched to the picked colour. Freckles, moles,
vitiligo, lines of age, stubble, a natural flush and five scars. They are worked out from the skin's own place in space, so they have no seams, and are drawn under
the paint and the tattoos. `doc.skin` holds a few numbers (no picture, no schema change). They describe a body as the face sliders do, so **they leave the device
only with the same opt-in, and an under-18 look never does**.

**Tattoos** (`tattooArt.ts`, `skinSurface.ts`, `composite.ts`). 24 designs drawn here in code: 16 pieces, 5 sleeves, 3 bands. A piece is laid on the skin itself,
outwards from its spot, so it runs whole over a joint or from one part to the next and keeps its proportions. A sleeve goes all the way round, meets itself, narrows
with the wrist and fades out. The ink takes the skin's own light and lets some of it through. Pick a design, tap a place; then turn, size, mirror and fade it, or drag it.

**The forearm** (`bodyChart.ts`, found by lane/cast-one). A second chart follows the elbow. New layers use it; a layer saved before keeps the old one, texel for texel.

| Forearm, front | before | after |
|---|---|---|
| kit woman: skin counted twice | 33.8% | 0% |
| kit woman: the worst stretch (95th percentile) | 10.4 x | 1.7 x |
| kit man: the worst stretch | 5.7 x | 1.3 x |
| finished woman (cast-one's file): counted twice | 15.0% | 0% |
| finished woman: the worst stretch | 7.1 x | 1.35 x |

## The hair library (`lib/babylon/creator/hair/fine*.ts`)

One set of hair for the finished bodies, used by the builder, by a player in a match and by anybody the game dresses through `dressHeroOne`. It goes in under the same
35 style ids and the seven beard ids, so nothing a player owns or saved is renamed. Today's body keeps its own hair.

- **Made on the head the player made**, at the time it is worn, not baked into a body's file: a long jaw, a wide skull and either body get a hairline of their own.
- **Coverage, not colour, is what thins it.** A hairline, a fade and a beard's edge are places where fewer hairs grow, with the skin between them.
- One picture for all of it, `public/models/hair/hair.webp` (sixteen bands) with its relief, and a small one for phones. Drawn by `scripts/avatar/hair/atlas.ts`.
- Inside the hair budget as it stood (`HAIR_BUDGET`: 24,000 triangles on a computer, 12,000 on a phone, 5,000 in a crowd, two draws), the longest beard included.
- **To add a style**: write its recipe in `fineStyles.ts` from the parts in `fineKit.ts` (`crown`, `combed`, `lock`, `fall`, `toTie`, `curls`), then look at it on both
  bodies without a browser: `npx tsx scripts/probes/builder-bar/hair-look.ts out.jpg her "Wavy,Afro+full"`. `fineStyles.test.ts` holds every style to the budget, to a
  hairline that thins out, and to never growing over the face.
- **That sketch is not proof.** What a style looks like is judged on the game's own page: `scripts/probes/hero-closet/shots.mts` with `QUICK=1` and a `STRIP` of looks. It
  stops at the first shader error.
- **One piece from root to tip.** A lock or a rope is one strip of triangles. The head holds it as far as the jaw, then the swing takes over a little at a time.
- **The painted scalp carries the edge** (`scalpPaint.ts`, `heroOnePaint.ts`), so the cards can start a little behind the hairline.
- **The hijab is a fitted one** on these bodies, the kind an athlete wears, in one matte cloth: hair, ears and neck are covered from every side and the neck of it runs on under the collar, so no skin shows between them. The ears are taken off under it (the switch the Creator's hidden ears use) so it lies flat over them, it spans temple to jaw and head to neck in one line, a stitched hem goes round the face, and a loose turn with two or three folds lies round the neck. Today's body keeps the long drape.

**Fade, and who picked it.** Every account is born with the style `Fade` saved, and the woman was made with braids of her own. `doc.hair.picked` in the saved look says the
player picked it: with the mark she wears a Fade, without it her braids, and the Closet names the braids as worn. The mark is written by a pick in the Closet, a roll, a
starting face, and a style changed in the Athlete Creator. It is one yes in the saved look, no table and no column. An older build drops it and shows her braids. A Fade
picked before this carries no mark, so she sees her braids until she picks it again. The Athlete Creator does the same: with no mark it shows her Cornrow Ponytail as worn, so a tap on Fade there is a change and gets the mark.
- **Two styles, two names (coordinator, 2026-12-26).** Her file's own hair is **Cornrow Ponytail**: what a new woman starts with, free, one tap to go back to on the Hair tab, in no store list. A picked
  "Box Braids" is the loose braids on both bodies, and "Braided Ponytail" stays the one long braid its owners have.
- **Durag and Headwrap** are made for these heads too (`fineCovers.ts`): the durag a tight cap with a sewn edge, a seam and a short tail outside the jersey, the headwrap five pleated turns.
- **His Fade is the library's**, the same cut as hers, on a phone and a computer (coordinator, 2026-12-26): the fade in his file has a hard edge at the back and the temple, and its sides are painted black. An untouched account wears it too.
- **A beard is painted on the face under its hairs** (`fineBeards.ts`, `GeoBuilder.beard`): the second colour of the scalp's picture, drawn as fine strokes in the skin's shader, so it thins to
  skin hair by hair. The net and the strands stand inside that edge. Stubble is all paint. A combed net lies under the coils of a thick beard (on a phone it is combed all through).
- **Long hair lies on the back** (`parts/swing.ts`, `on`): a hanging chain never swings further into the body than where it was laid, so it does not sink into the shoulders when the body bends forward with the head up.
- **A phone's thick beard is hairs, not a sheet** (`fineBeards.ts`, `PHONE_ROOM`): one soft bed and as many fine hairs as the hair on the head leaves triangles for (up to 1,100); under long braids there is
  little room and it keeps the two combed nets.
- **The painted hairline is the hair's own colour** (`scalpInk`, `scalpGrain`): fair, red and dyed hair breaks up hair by hair at its edge; dark hair keeps the soft shadow. Nothing is painted on the ear.
- **The white of the eye** (`eyeWhite`, `EYE_AT`, `LID_SHADE`): half its light on the deepest skin, all of it from a medium one up, and darker under the upper lid and in the corners. The iris is left alone.
- **The eye takes no flat light** (`heroOnePaint.ts`): the light rig adds 6 % of a material's colour to everything, and the eye's is white, so a brown iris drew slate grey. The painter takes that floor in the
  eye's own colours, and dims the sky the eyeball mirrors, as a socket does.
- **Light hair keeps less of the sheet's lines** (`LIGHT_LINES`, `fineShade.ts`): they are drawn for dark hair, and on blond or grey read as wood grain. Black hair is as before.
- **A ball of coils is lit as a ball** (`BALL`, `fineKit.ts`): lit by its own steep edge, an Afro had a dark band with a saw's teeth over the forehead.
- **The ear's top is read from the plain head** (`earTop`): so a headband and a hairline do not jump as a face is widened.
- **What hangs is put on the head last** (`parts/swing.ts`): once more just before the frame is drawn, because a pose written after the swing's own step left the hair standing off the scalp.

## What is worn on a finished body (`lib/babylon/core/finishedAcc.ts`)

Headbands, wristbands, sleeves, socks and the chain are cut from the body's own skin, lifted a millimetre or two and moved by the same joints. They were stiff rings hung
on the bones; now a sleeve bends with the elbow and a band sits on this forehead. Everything worn is at most two draws.

## Who still falls back to the old body (owner, 2026-12-25: "All new bodies everywhere, no more weak models")

The list is docs/HERO-CLOSET.md, sections 1, 2 and 5. "Closed" = the rule (`heroOneWho.ts`) lets the player wear the finished body with that part showing on it.

| What sent a player back | Now | How, or why not |
|---|---|---|
| 17 of the 35 hair styles, Bald | closed | the hair library, every style on both bodies; the painted stubble comes off with the file's clean face |
| Curly | **open, held back** | keeps today's hair, whole (`HELD_BACK` in `fineStyles.ts`); the library's Curly is made and waits for its own round |
| Beards (7) | closed | the same library, on the jaw the player made |
| Beads, cuffs, bands, a second hair colour | closed | placed on the new styles |
| Face options, sliders, a sculpted face | closed | the files' 26 face shapes; Thick, Thin, Straight and Bold brows are drawn on the skin (`finishedBrows.ts`) |
| Special eyes | closed | |
| A woman | closed | cast-one |
| Another height or build | closed | the same scale as on the old body |
| A sculpted body, girth | closed | carried over from the old body's surface (`finishedRef.ts`) |
| Paint, tattoos, skin marks | closed | the same chart, carried over, so everything already placed stays in its place |
| Parts, Creator clothes, full suit, hidden parts, the Lab Visor | closed | the same way |
| Headbands, wristbands, sleeves, socks, chain | closed | cut from the body's own skin (`finishedAcc.ts`) |
| Bought and earned jerseys and shorts | closed | in their own colours; the two jerseys with a cut of their own are let out to these bodies |
| Bought shoes | closed | the Evolution Low-Tops are a shoe of their own (see below) |
| Blue, green or grey skin | closed | worn as picked |
| The owner's scan | open | his own body; not touched |
| A look that could not be read (no network) | open, on purpose | a guess could hide something he owns |
| A device drawing through WebGPU | open | the recolouring is WebGL only, which is what the game uses |
| The Muscles tab | open | no finished body has muscles modelled under its clothes |
| Sports, fights, boards and vehicles with an outfit of their own | open | each needs its outfit on these bodies (HERO-CLOSET.md section 6) |

**What a buyer of shoes sees.** (The owner, 2026-12-25: yes, the Low-Tops get their own shoe. Built by lane/outfits, 2026-12-27.) The store has two pairs, and on the finished
bodies, him and her, on a computer and a phone, they are now two shoes:

| | Flight Trainers (free, every account) | Evolution Low-Tops (800 coins, unchanged) |
|---|---|---|
| shape | mid cut, over the ankle | low cut, the ankle bare above a short sock |
| upper | white, a dark side panel | dark knit with a sleek toe and eyestay, crossed white laces, on every colour |
| sole | thin and white | deep and carved, thick at the heel, cut away at the arch, with a moulded cup up the heel |
| where the player's colour goes | the upper | the sole and the heel cup: its own cyan until a colour is picked |
| what stays readable | the panel turns dark or pale to suit the colour | the outsole line and the heel's lettering do the same |

So a free player who picks the same cyan no longer looks like the buyer. The free pair is as it was. The pair is a file of its own (`public/models/players/shoes/`, 479 KB on a
computer, 397 KB on a phone), fetched only for someone who wears it; if it will not load, the free pair stands in, in the bought colour, as before. Switch: `art.finishedShoes`
(1; it reaches only the finished bodies). Made by `scripts/avatar/hero-one/lowtops.py`, put on by `lib/babylon/core/finishedShoes.ts`; a later pair is one more file and one more
row there. **Not covered:** a computer far copy of the player's own body does not exist, so there is none of the shoe either; the owner's own body wears its own made pair.

## Face sliders, measured (2026-12-27)

`lib/creator/look/sliderReach.test.ts` holds each nose, mouth, jaw and chin slider to a least movement, in millimetres, where its name says it acts, on both finished heads.
"Jaw width" and "Jaw slim" moved only the chin; now the jaw goes along (about 9 mm wider, 8 mm slimmer). "Length" made the jaw wider and the face no longer; now the chin comes
9 mm down and the jaw keeps its width. The blends are `SHAPE_ALSO` in `faces.ts`; amounts by eye (assumption). Saved numbers are untouched; a face that uses one of the three looks different on a finished body.

**Three shapes the files lack** (for the next body build; both heads, both tiers; targets on the skin, the teeth and, where it applies, the lashes):

| Name | What moves | At full |
|---|---|---|
| `mouthHigh` | the whole mouth and the skin round it, up or down between the nose and the chin; nose base and chin stay | 5 mm up; used at -1 for 5 mm down |
| `lipsBow` | the bow of the upper lip: its two peaks up, the dip between them down; the seam and the corners stay | peaks 2 mm up, dip 1 mm down; used at -1 for a flat upper lip |
| `lipsThin` | both lips thinner from the outside in; **the seam stays shut** | 4 mm less in height |

`lipsThin` is needed because the slider of that name is `lipsFull` turned round, and that opens the mouth (1.1 mm at the slider's end today, 2.1 mm if it went twice as far), so it stays as weak as it was.

**The eyes, measured the same day.** In the body files "Upturned" lifts the eye's inner corner 2.6 mm and leaves the outer one: eyes that fall to the outside, and "Downturned" the reverse.
The two are read the other way round now (`SHAPE_TURNED`), so each does what its name says. "Eyes narrow" and "Brow heavy" went two thirds as far as "Eyes round" and the raised brow; now as far.
For the next body build: `eyesUpturned` / `eyesDownturned` on the OUTER corner, 3 mm up / down (in `scripts/avatar/hero-one/faces.py` that is `eye-corner1`, not `eye-corner2`), the inner corner still.
The two lines in `faces.ts` go in the same change; `sliderReach.test.ts` fails if only one of the two is done.

## Round three, closed and open (2026-12-27, seen in the 1v1 on a phone; the six people on a computer too)

| What | Now |
|---|---|
| Jaw width, Jaw slim, Length | closed: they do what their names say, measured |
| Eyes tilt up / down | closed: they were the wrong way round; a tilt by the outer corner waits for the next body build |
| Flat patches in Locs and Box Braids; dyed hairlines; the back of blond Straight; full beard on a phone | closed |
| Straight and Bold brows on her | closed |
| Long hair whose colour alone is changed | closed: the hanging part kept the old colour, on every body. A repair, so it has no switch |
| Lips thin, the lip's bow, the mouth's height | open: three shapes the body files lack (above) |
| Curly | open: today's hair until its own round |
