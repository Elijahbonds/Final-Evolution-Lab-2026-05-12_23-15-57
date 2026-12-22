# The cleaned mocap library (2026-12-21)

The owner asked: "Edit all those animations and clean them up so they are usable." 47 DeepMotion takes became 211 clips
(196 single moves and 15 loops) in `public/models/clips/mocap/library/`. The library itself is loaded by nothing yet;
twelve of its clips are cut into game slots (next section).

## Placed in the game (2026-12-22, owner: "identify and appropriately place the dunks, dribbling etc.")

`lib/babylon/anim/authored/mocapOwner.ts`, from `scripts/mocap/cleanup/slots.py`. Knob **`anim.ownerMoves`** (default **1**; 0 = every slot as before).
Every clip keeps its slot's length and beats, so no timing window, make chance or ball path changed. **Bodies change: not yet felt by the owner.**

| Slot | Owner's capture | Where |
|---|---|---|
| `dunk_360_spin` | `My_Movie_123` 19.4 s | Dunk Contest, 1v1, 3v3 |
| `dunk_360_windmill` | `My_Movie_7` 1.2 s | Dunk Contest, 1v1, 3v3 |
| `dunk_between_legs` | `IMG_0178` 1.6 s | Dunk Contest, 1v1, 3v3 |
| `dunk_double_eastbay` | `My_Movie_195` 6.9 s | Dunk Contest, 1v1, 3v3 |
| `dunk_double_clutch` | `IMG_0242` 36.8 s | Dunk Contest, 1v1, 3v3 |
| `bball_dribble_idle`, `jumpshot`, `bball_follow_through` | `My_Movie_196` 1.2 s, `My_Movie_197` 2.7 s | the street-court shooter only (`venice_hub`, `city`) |
| `tennis_serve`, `tennis_swing`, `volleyball_spike`, `golf_swing_full`, `baseball_swing` | `My_Movie_198` | their sports |

**Hands are pinned** to the ball, bat or club on the beats (there is no ball in a capture): `assumption:` the pins are the authored clips' own points.

**Not placed, and why.** The player's dribble moves (crossovers, idle) in 1v1 and 3v3: the ball runs on hand-built paths there, so a captured arm
would leave it. The eastbay (the Rider dunk the owner signed off) and the seven dunks already cut from these takes stay. The pitch and the quarterback
throw start side-on and would snap 90° out of the ready stance.

**Names** were redone from side and front views (`scripts/mocap/cleanup/names.py`): several "between the legs" were windmills, and the tennis
forehand and backhand were swapped.

**Use one:** `lib/babylon/anim/mocapLibrary.ts` (`loadMocapLibrary`, `loadLibraryClip`, `buildLibraryClip`, `sampleRoot`).
The keys never move the root. `root` carries the travel and the jump for a caller that has none of its own, and `turnDeg` is the turn the
caller's root takes over at the end.

**What the cleanup does** (`scripts/mocap/cleanup/clean.py`): cuts at video edits, repairs one-frame pops, smooths, puts the body on the
floor, makes each jump a free-fall arc timed off when the feet leave and land, speeds slow motion up, holds planted feet still, brings the hands together on
a bat or a club, hangs the body from the rim, trims folded or waiting ends, and turns every clip to face forward.

**Assumptions to check by eye:** the move names marked `sure: false`; nobody hangs longer than about 1.04 s, so a dunk that does was slow
motion (26 clips sped up); the grip is 11 cm on the bat and 10 cm on the club; the rim holds the hands at 3.03 m.

**Left out:** `My_Movie_18` 96.3 s and `IMG_3964` 7.2 s (tracking lost), three title cards in `My_Movie_91`, and `My_Movie_156_v2` (a duplicate).

**Rebuild:** `MOCAP_RAW=<raw .bvh folder> MOCAP_OUT=<out> python3 scripts/mocap/cleanup/clips.py`, then
`npx tsx scripts/mocap/gen-library-clips.mts <out>`. The raw and cleaned `.bvh` files stay off this repo.
