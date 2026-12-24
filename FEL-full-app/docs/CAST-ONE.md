# Cast-one: two characters to the console bar (`lane/cast-one`, 2026-12-24)

The bar is phase 3 of the console plan (`docs/PLAN-CONSOLE-10PHASE.md` on `lane/console-plan`) with the numbers in
`docs/ART-BRIEF-CONSOLE-GRADE.md` section 1. Its real test is a blind vote on gameplay-camera pictures by people. **Nothing in this file
is that vote.** These are the maker's own scores, for deciding what to work on.

**The scale.** 10: a stranger could not tell it from a current console sports game at that distance. 7: good, with something small to
point at. 5: clearly a game model of an older kind. 3: the first thing you would complain about. All scores are read off frozen frames
of the running 1v1 in its own light.

## Round 0: hero-one as he was delivered (a1f4c40e)

| Quality | Close, desktop / phone | Waist, desktop / phone | Play, desktop / phone | What is wrong |
|---|---|---|---|---|
| Skin: colour that varies like living skin | 4 / 4 | 4 / 4 | 4 / 4 | One brown from forehead to wrist. No redder cheeks, nose, ears or knuckles, no darker eye sockets, no beard shadow with an edge |
| Skin: soft light at the edges | 3 / 2 | 3 / 3 | 4 / 4 | Hard edge from lit to dark; the nose has a white line down it |
| Face shape | 5 / 5 | 5 / 5 | 5 / 5 | Believable but plain: flat brow, almost no eyebrows, a mask-like calm |
| Eyes | 5 / 4 | 5 / 5 | 5 / 5 | A flat iris with a grey cast, no shadow from the upper lid, no wet line at the lower one |
| Hair | 3 / 2 | 4 / 2 | 5 / 4 | Desktop: black chips glued on, one hard front edge. Phone: a moulded cap |
| Hands | 4 / 3 | 4 / 3 | 5 / 4 | Smooth, one colour; no nails, knuckles or tendons to speak of |
| Shoulders and arms | 5 / 2 | 5 / 2 | 4 / 4 | Narrow, sloping, no muscle; on the phone flat facets |
| A body that carries weight | 4 / 4 | 4 / 4 | 4 / 4 | A slim shop dummy, not somebody who plays |
| Cloth: hang, folds, creases | 5 / 4 | 5 / 4 | 5 / 4 | The jersey is a smooth tube; only the shorts fold, and only straight down |
| Kit design | 5 / 5 | 5 / 5 | 5 / 5 | One plain off-white that turns beige in this light |
| Shoes | 7 / 6 | 7 / 6 | 7 / 7 | Read as made things. Leave them |
| **Average** | **4.5 / 3.7** | **4.6 / 3.9** | **4.8 / 4.6** | |

### The gaps, in the order a stranger notices them

1. **The body.** At play distance the outline comes first, and his is narrow and slack. It costs nothing to fix on a phone.
2. **Hair.** Chips on desktop, a helmet on phones.
3. **Skin.** One colour, hard shading, and it goes to mud in the face.
4. **Phone shoulders and arms:** facets.
5. **The face:** brows, eye sockets, a mouth and jaw with some character.
6. **The jersey:** no folds where the body turns, and a plain design.
7. **Eyes:** lid shadow, a dished iris, a wet lower line.
8. **Hands.**
9. Shoes: last, if at all.

The coordinator's expected order had skin first and shoulders fifth. The pictures put the body first: hero-one kept the kit body below the neck
exactly, and that body is slim.

## The system: one spec, one command

`scripts/avatar/hero-one/cast.sh <spec id> <file name> <CC0 packs folder> <work folder>` reads `specs/<id>.json` and writes everything the game
expects in `public/models/players/<file name>/`: the desktop file, the phone file (from the same person, by the same run), the three far copies
(`lodSpec.ts`) and their rows in `lib/babylon/config/bodyLods.json`. Given the dumps of a run in the game it ends with `check.py`.

**What a spec says.** Weights are of MakeHuman's CC0 sculpting targets; `*` in a name is both sides.

| field | what it sets |
|---|---|
| `sex`, `race` | the base body; `race` is a mix that adds up to 1 |
| `body.size`, `body.head`, `body.macro`, `body.shape` | build and muscle below the neck, the head's size on it |
| `face` | the face, by named sliders |
| `skin` | `tone` (linear colour), `lips`, `palm`, `nail`; `melanin` and `blood`: how much these vary from place to place; `lines`, `veins`, `relief`, `freckles`; `photo`: the CC0 skin its fine detail comes from |
| `hair` | `style` (`coils` or `braids`), `ink` (colour), `line` (the hairline: degrees round from the nose, height), `fade`, `fade_side`, `fade_from`, `fade_to`, `short`, `long`; for braids where rows start and how long they hang |
| `beard`, `brow`, `open_eyes`, `iris` | optional |
| `rest` | the face at rest: named face shapes and how much of each (a hint of a smile, a brow), pressed into the file, so nobody stares blankly |
| `kit` | `number`, `main`, `panel`, `trim`, `loose` (how wide the jersey is cut) |

**Every body stands on the kit's 22 joints, not moved.** That is why every clip, the foot planting and the tear test hold for a new person
without new work, and it is the limit: a spec changes build, not height or limb length (the game scales a whole body for that).

**Names are stable** (lane hero-closet dresses by them): materials `skin`, `skin.face`, `eyes`, `hair.<style>`, `hair.brows`, `teeth`,
`jersey.<id>`, `shorts.<id>`, `shoes.<id>`; on a phone `skin`, `eyes` and one `jersey.<id>` sheet for all that is worn and the hair. Each carries
`extras.felDress`: the painted colours, the iris, where each garment sits on a sheet, where the number and name are.

**Seen in the game:** `?art.heroOne=1` for him, `?art.castOne=1` for her. Both ship 0, and at 0 neither is loaded.
