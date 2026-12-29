# Hand-off: world-integrate

Branch `lane/world-integrate`, from `lane/join-17` at `89e0d2d5a`. One new switch, `world.one`, ships **0**; no other default moved. What it does:
`docs/WORLD-ONE.md`.

## 2026-12-29, second pass: crossing without a hitch (`world.one`, still 0; no new switch)

**What was wrong.** On the test drive single pictures took 0.5 to 0.9 s, setting off for the Coast, stepping ashore and sailing home, while the game's own
code took 9 to 28 ms of them. The graphics driver finishes a shader's work the first time something is drawn with it, and a new place brought a dozen at once.
**What is done.** What is about to be seen is drawn once beforehand, one new look a frame, clipped to one pixel (`lib/babylon/core/firstDraw.ts`): the Coast and
the garden before you may come, what you never saw of the city before you sail home, the market and each townsperson as they land. A townsperson waits
under their spot until they are one body, then stands up whole (`lib/adventure/coast/comeUp.ts`).
**Measured, the same drive, phone profile, a computer without a graphics card:** pictures over 0.2 s after the start: 17 to 19 before, 5 now; the longest 0.92 to 1.06 s
before, 0.31 s now; sailing home 0.78 to 0.87 s before, 0.26 s now. Draws and textures at most 119 and 141 MB, unchanged budgets.
The drive's own clock was at fault for some of them (it stood still inside a frame, so "stop after 4 ms" loops never stopped); with that alone put right there were still
nine up to the end of the beach, the longest 0.82 s. What is left is shaders being compiled, which this browser cannot do in the background and most phones can. **Still no real phone.**
**Also:** in the plane on the Coast the spell buttons are put away and no spell is cast.
`assumption:` a townsperson may take a second or two longer to appear; the city keeps you off its shore for at most 4 s while its unseen parts are drawn (not seen to matter).

## 2026-12-29: the parts act as one world (`world.one`, 0)

**Connects now, in one scene with one player and no page load:** the city and Venice's park, your home and the street, the Coast with its magic, your home
there and a sparring ring, the plane between Skyfield and the Coast's strip (`travel.coastStrip`, merged from `lane/travel` at `9d82a5191`), the Sanctuary's island. Your spells, health and board carry over; the Coast's spells are lent and handed back.

**The test drive, real pages, phone profile, on a computer without a graphics card:** 69 s of play, 4,115 frames: street, in at the door, out, Coast, stone,
flowers, the stone gone again, through the town, a fight won, city. 1 page load, the same engine, host and body at the end, never stuck.
Textures at most 141 MB (the shared phone ceiling is 230, the hard limit 256). The city alone, seams on and `world.one` off, reads 109 MB by the same count, so
the homes and soft marks add about 5. Draws on the Coast at most 137 (its row is 164). Page memory 293 MB at the start, 259 at the end. Frame times here say
only that no part of the run is slower than another (13 to 16 a second everywhere); single long frames: 0.6 s setting off for the Coast,
1.1 s stepping ashore, 0.9 s sailing home. **A real phone has not been measured.** The page's only errors were the drive's own server having no game API.

**The plane, the same way** (`seams/flight.mjs … strip` with `world.one` 1): Skyfield, over the sea, down on the Coast's strip, out, in again and home: one page, never black,
textures at most 144 MB, 92 draws. A computer-size drive reads the same: 1 page load, 141 MB, 148 draws on the Coast.

**Wall-run and grapple:** hooks only (`lib/adventure/traverse/traversePlugs.ts`), nothing taken from another branch, no switch rows yet.

**To judge, all reversible:** `assumption:` the ring's place (150, -25), its three creatures and that losing costs nothing; the phone ceiling of 230 MB and the
180 s after which an empty place is let go.

**Not joined:** the story's scene (owner question in `docs/handoff/travel.md`).
The long frames and the spell buttons over the plane: see the second pass above.
