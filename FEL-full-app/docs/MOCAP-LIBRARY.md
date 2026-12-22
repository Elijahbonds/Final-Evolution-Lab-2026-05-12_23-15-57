# The cleaned mocap library (2026-12-21)

The owner asked: "Edit all those animations and clean them up so they are usable." 47 DeepMotion takes became 211 clips
(196 single moves and 15 loops) in `public/models/clips/mocap/library/`. **No mode plays them yet.** The owner looks first, then they go in one
mode at a time.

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
