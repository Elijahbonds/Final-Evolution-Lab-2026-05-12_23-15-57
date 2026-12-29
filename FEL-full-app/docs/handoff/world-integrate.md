# Hand-off: world-integrate

Branch `lane/world-integrate`, from `lane/join-17` at `89e0d2d5a`. One new switch, `world.one`, ships **0**; no other default moved. What it does:
`docs/WORLD-ONE.md`.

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
**Seen, not fixed:** the Coast's spell buttons stay on the screen while you fly the plane there. No loading screen, but the long frames above are felt as a hitch: the next thing to spread out.
