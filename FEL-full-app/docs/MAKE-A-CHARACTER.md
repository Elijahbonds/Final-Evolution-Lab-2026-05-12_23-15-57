# Make a new character

You fill in one short file. One command checks it, builds the character, tests it and draws a picture. A person can do this,
and so can a small language model on the owner's Mac: the file is only choices from lists, and every mistake is answered in
plain words with what would be right.

Everyone made here is an invented adult. Do not describe a real person, and do not name another game, in the file.

## What the computer needs

A Mac with an Apple chip (M1 or newer, 16 GB of memory) or a Linux computer, with:

| What | How |
| --- | --- |
| This project, with its packages installed | as for any work on the app (`FEL-full-app`, Node 20 or newer) |
| Python 3.13, exactly | Mac: `brew install python@3.13` |
| About 3 GB of free disk (the set-up is 1.4 GB) | |

Then once, from `FEL-full-app`:

```
npx tsx scripts/avatar/hero-one/make.mts --setup
```

It puts Blender (as a Python module, 5.2.6) and three free packs in `~/.fel-character`, outside the project, and checks each
pack's fingerprint. Every pack is CC0: free for any use. After that no internet is needed.

## The steps

1. **Copy the example.** `scripts/avatar/hero-one/specs/people/example.json` to a new name in the same folder, like `river.json`.
2. **Change the choices.** The lists are below.
3. **Check it** (a second): `npx tsx scripts/avatar/hero-one/make.mts scripts/avatar/hero-one/specs/people/river.json --check`
4. **Fix what it says**, and check again until it says `ready to build`.
5. **Try the look** (faster, half-size maps): the same command with `--quick` in place of `--check`.
6. **Build it properly:** the same command with nothing after the file.
7. **Look at the picture** it names at the end. `OK` lines are measured. Whether the person looks good is for eyes: compare the
   face, the hands and the hair with the finished man and woman.
8. **Keep it:** the same command with `--install`. It copies the files into `public/models/players/<name>/`.

If a step stops, the message says whether to change the file or whether it is the builder's fault, and names a log.

## The choices

| Line | Choices |
| --- | --- |
| `name` | small letters and hyphens: `river`, `river-two` |
| `role` | `player` (someone may dress them and shape their face) or `opponent` (they are who they are: a smaller file without the builder's extra shapes) |
| `sex` | `man`, `woman` |
| `build` | `slim`, `athletic`, `strong`, `heavy` (soft and wide), `big` (heavy with a lot of muscle) |
| `height` | opponents only: metres from the floor to the top of the head without hair, 1.55 to 2.15. Without it, about 1.71 |
| `age` | 18 to 60; 25 when left out |
| `roots` | the bones of the face, in parts that add up to 100: `african`, `european`, `asian` |
| `skin` | `deep`, `dark`, `brown`, `tan`, `olive`, `light`, `fair` |
| `freckles` | `none`, `few`, `many` |
| `eyes` | `brown`, `dark brown`, `hazel`, `green`, `blue`, `grey` |
| `expression` | `calm`, `friendly`, `focused`, `sure` |
| `warmth` | `plain`, `warm` (deeper lips and fuller brows, for a pale face that washes out in strong light) |
| `beard` (men) | `none`, `light stubble`, `stubble` |
| `face.shape` | `oval`, `square`, `round`, `long`, `heart`, `diamond` |
| `face.brows` | `thin`, `natural`, `thick` |
| `face.brow_shape` | `straight`, `arched`, `soft`, `full` |
| other `face` lines | a number from -3 to 3, 0 is average: `jaw_width`, `chin`, `cheekbones`, `cheeks`, `nose_width`, `nose_length`, `nose_bridge`, `lips`, `mouth_width`, `eye_size`, `eye_tilt` |
| `hair.style` | `curls`, `short curls`, `buzz`, `cornrows`, or `none` (no hair in the file: the game puts one of its own hair styles on) |
| `hair.colour` | `black`, `dark brown`, `brown`, `auburn`, `blonde`, `grey` |
| `hair.fade` | `none`, `low`, `high` (not with cornrows) |
| `hair.hairline` | `low`, `natural`, `high` |
| `kit.number` | 0 to 99 |
| `kit.main`, `kit.side`, `kit.trim`, `kit.shorts` | `black`, `white`, `grey`, `navy`, `blue`, `sky`, `teal`, `green`, `lime`, `yellow`, `gold`, `orange`, `red`, `maroon`, `pink`, `purple`, `cream`, or a code like `#1f56b5`. `kit.shorts` is the same as `kit.main` when left out |
| `kit.fit` | `close`, `regular`, `loose` |

Needed: `name`, `sex`, `roots`, `skin`, `hair.style`, `kit.number`, `kit.main`. Anything else left out gets a sensible value.
Hands, feet, shoes and height are the same for everyone, because every body shares the skeleton the game animates.

## A worked example

The file (`specs/people/example.json`):

```json
{
  "name": "example",
  "sex": "man",
  "build": "strong",
  "roots": { "african": 20, "european": 55, "asian": 25 },
  "skin": "olive",
  "eyes": "hazel",
  "expression": "friendly",
  "face": { "shape": "long", "brows": "natural", "jaw_width": 1, "cheekbones": 2, "nose_width": -1, "nose_bridge": 2, "lips": 1 },
  "hair": { "style": "short curls", "colour": "dark brown", "fade": "low" },
  "beard": "light stubble",
  "kit": { "number": 27, "main": "navy", "side": "sky", "trim": "gold", "fit": "regular" }
}
```

Say you typed `"skin": "oliv"`, a number of `120`, and roots that add up to 80. The check answers:

```
river.json: 3 things to fix.
  1. skin is "oliv", which is not one of the choices. Did you mean "olive"? Choose deep, dark, brown, tan, olive, light or fair.
  2. roots add up to 80. They must add up to 100: add 20 more.
  3. kit.number is 120. Pick a whole number from 0 to 99.
```

Fix the three, run it again, and it says `ready to build`.

## For a small model doing this

Give it this page and the brief for the person ("a tall, calm guard in green"). Ask for the JSON only. Run `--check`, paste back
what it prints, and repeat until it says `ready to build`. It needs no other knowledge of the project. A person looks at the
picture before `--install`.

## Putting them in the game

`--install` only adds files. Nothing in the game loads them yet, on purpose: choosing who appears in which mode is a separate
step in code, and the finished characters are still behind a switch that is off (`art.castOne`, `lib/babylon/core/castOne.ts`).

The game's 24 opponents have their short specs in `specs/rivals/`, made the same way.

## New looks

A new hair style, colour or face shape is a change to the tables in `scripts/avatar/hero-one/character.ts`, not to a
character's file. How the builder works, and what was measured, is in `docs/CAST-ONE.md`.

**Hair for a player** is another thing: it is made in the game, on the player's own head, by the hair library (`docs/BUILDER-BAR.md`, "The hair library"). A character
made here keeps the hair in its file.
