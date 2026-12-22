# Ultimate stingers: the clip brief (lane/combat-hud, for the owner)

The owner, 2026-12-17: *"There should also be clips from higgsfield to create special moves and special finishers, ultimate attacks."*

What the coordinator recommended, and what was built:

- **Every move runs in the engine.** A special, a finisher and an ultimate are played by your own fighter against the real
  opponent: a camera swing, a hit-stop, a colour grade, speed lines and the mode's own hit effect (`lib/babylon/combat/superDirector.ts`).
  A generated clip cannot show your character or the person you are fighting, so a clip never plays the move itself.
- **A clip only opens an ultimate, and it shows no person.** It is a short *stinger* before the in-engine ultimate: the partner
  powering up, the arena lighting up, an energy burst. No avatar, no face, no body, no opponent, no text, no logo.
- **The slot is built; the clips are yours to make.** Higgsfield needs your subscription and key, so nothing was generated and no
  clip ships. With no clip the in-engine beat plays alone, exactly as it does now.

## Where the files go, and the switch

- One file per ultimate: `FEL-full-app/public/clips/ultimates/<id>.mp4`, the ids below.
- The switch is `combat.clipStingers` on the feel panel (group "Combat · bars and supers"). It ships **0**: nothing is looked for. At 1
  a fighting mode asks its own site for its own ultimate's file once, when the mode loads; a missing file is skipped quietly.
- How it plays (`lib/babylon/combat/clipStinger.ts`): at most **2 seconds** (a longer file is cut at 2 s), **muted** (the element is
  muted and no audio track is ever played), full screen over the stage, **skippable** with any button or tap, never under reduced
  motion. The game holds while it plays and the ultimate's in-engine beat follows it.
- No outside call and no dependency: the browser's own `<video>`, from this site's `public/` folder.
- **The story and the Battle Royale do not open with a stinger yet.** Their fights keep running under the screen (the BR has other
  players; the story's sim has no hold), so their two files (`adventure.ultimate`, `adventure_br.ultimate`) are briefed below but not
  looked for. The five arena fights (Karate VS, Mixed Combat, Duel, Showdown, Karate) hold for one.

## Limits for phones

| | Limit | Why |
|---|---|---|
| Length | 1.2 to 2.0 s (2.0 s is a hard cut) | A stinger, not a cutscene: the fight is waiting |
| Size | 1280 x 720 or smaller, landscape 16:9; keep the action in the centre 9:16 strip | Upright phones crop the sides (`object-fit: cover`) |
| File | H.264 (High profile), MP4, `+faststart`, no audio track | Plays inline on iPhone and Android without a decoder download |
| Bit rate | 2.5 Mbit/s or less; under **600 KB** per file | Loads on a phone network before the meter fills |
| Frame rate | 30 fps | Matches the phone tier's frame budget |
| Content | No person, no face, no body, no text, no logo, no brand, no flashing faster than 3 times a second | The avatar-free rule; the photosensitivity guideline |

A suggested encode (yours to run; not part of the app): `ffmpeg -i in.mp4 -t 2 -an -vf scale=1280:-2 -c:v libx264 -profile:v high -b:v 2400k -maxrate 2500k -bufsize 5000k -r 30 -movflags +faststart <id>.mp4`

## One prompt per ultimate

The names are `[PLACEHOLDER]` court words until you name them (a shipped name, DRAGON, CHI BURST and RISING DRAGON FLASH, stays as it
is). Every prompt ends with the same guard line: *"No people, no faces, no hands, no characters, no text, no logos. Abstract energy and
the arena only. 2 seconds."*

| Mode | Ultimate id (the file name) | Name | Prompt |
|---|---|---|---|
| Karate VS | `karate_vs.ultimate.mp4` | DRAGON | A dark dojo floor at night. A single ribbon of gold light coils up from the boards into a rising spiral, sparks lifting off it, and bursts into a ring of warm light that fills the frame. Slow push-in, low angle. |
| Mixed Combat | `mixedcombat.ultimate.mp4` | DRAGON | A raised octagonal ring under hard top lights. Gold embers rise off the edge of the platform and the lights snap on one by one around the ring, then a wave of heat shimmer sweeps across the floor. Orbiting camera. |
| Duel | `duel.ultimate.mp4` | `[PLACEHOLDER] Full-Court Press` | A stone dueling disc under a pale sky. Three blue-white streaks of light cut across the frame one after another, each leaving a fading trail, then the disc's rim lights up all the way round. Locked-off wide shot. |
| Showdown | `showdown.ultimate.mp4` | RISING DRAGON FLASH | A walled arena at dusk. Violet and gold energy gathers into a column at the centre of the floor, the column surges upward and the arena gate glows white. Camera tilts up with the column. |
| Karate (the horde) | `karate.ultimate.mp4` | CHI BURST | A dim digital arena floor. A gold shockwave ring expands outward from the centre across the floor, pushing a wave of light particles ahead of it. Overhead camera. |
| The story | `adventure.ultimate.mp4` | `[PLACEHOLDER] Downtown` | Your partner's element as pure energy: a small glowing creature-shaped spark of light (no face, no detail) spirals up and bursts into a nova of colour over a stone courtyard at dusk. Wide, slow orbit. |
| The Battle Royale | `adventure_br.ultimate.mp4` | `[PLACEHOLDER] Lights Out` | A hillside at dusk. Teal energy wings of light unfold across the frame and fold into a bright nova, then the light dims to black. Wide shot. |

## The licence line you must keep

Before a clip ships, check Higgsfield's terms for your plan: the plan must allow **commercial use** of generated video in a paid app,
and the output must be yours to use. Keep this line with the files (for example in `public/clips/ultimates/LICENSE.txt`):

> Generated with Higgsfield under the owner's paid plan on `<date>`; commercial use permitted by the plan's terms; no third-party
> likeness, character, logo or music; prompts recorded in FEL-full-app/docs/CLIPS.md.

Nothing generated may show a real person, another game's character, move, effect or interface, or a brand.

## Turning it on

1. Put the files in `public/clips/ultimates/` with the names above (any subset: a mode with no file plays its in-engine beat).
2. Set `combat.clipStingers` to 1 on the feel panel and play each fighting mode's ultimate on a phone, upright and sideways.
3. Commit the files, change `COMBAT_CLIP_STINGERS` in `lib/babylon/combat/supers.ts` to 1, and update `clipStinger.test.ts`'s
   "ships no clips" check to name the files you added. (A clip is a `public/` file the deploy carries; that change is yours.)
