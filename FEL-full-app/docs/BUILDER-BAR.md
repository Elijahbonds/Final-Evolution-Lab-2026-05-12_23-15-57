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

## What waits for the finished bodies (lane/cast-one)

The nineteen further face shapes, the finished woman, and paint, tattoos and skin marks ON the finished bodies. Until those land, a look with any of them keeps today's
body in every mode (`heroOneWho.ts` says so), exactly as it did for paint: nothing goes missing. The painter must be given all the skin parts (`Body`, `Body_face`,
`Body_under`), and joint weights go through `limbNames` / `foldWeights` once lane/rig-bar lands them.
