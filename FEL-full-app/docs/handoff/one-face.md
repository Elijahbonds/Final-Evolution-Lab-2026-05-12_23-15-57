# One face (`lane/one-face`, 2026-12-30)

Phase 1 of the people pass (`docs/PLAN-NOTHING-WONKY-10PHASE.md`, on `lane/rich-street`).

**What it is.** One rule and one component for a person's small picture: their picture if it loads, otherwise their
initials on one of eight colours picked by their name. The same person is the same colour on every screen. Five sizes
(24, 32, 48, 80, 160 px). A picture that fails to load falls back to initials.

**Switch.** `ui.oneFace`, ships **0**. Off, each screen draws exactly what it drew before; a test holds the old lines.

**Where it is wired (three screens).**
- The coach's roster strip: was the same grey circle for every athlete.
- The group video tile with the camera off: was a cyan-ringed circle; one-word names gave two letters here and one elsewhere.
- The team and media kit photo: was a gold-letter square, and a picture that failed to load showed a broken image.

**Pictures.** `docs/handoff/one-face-film/1-computer-old-beside-new.jpg` and `2-phone-old-beside-new.jpg`, taken from the
real components on the dev-only page `/dev/one-face` with made-up names. The dev page is a 404 outside development.

**Cost.** No 3D, no image files, no new dependency. The feel panel is not added to any page's bundle: the switch is
asked for after the page is up.

**Tests.** `lib/people/face.test.ts`, 9 tests: the switch; the old drawings kept; initials in any script; the same colour
for the same name; forty names use all eight colours; every colour pair reads at 7 to 1 or better; only safe picture
addresses are loaded.

## Flags

- **A changed rule, visible when on:** a one-word name gives one letter (the group tile gave two). Initials are the first
  and last word (the team photo used the first two words).
- **A changed shape, visible when on:** the team photo becomes a circle (was a rounded square).
- **New numbers:** the five sizes and the eight colours. No existing feel number changed. No test relaxed.
- `assumption:` picture addresses are accepted only as https, a site path, a blob or an inline PNG, JPEG, WebP or GIF.
  A plain http address is treated as no picture.

## Not done yet (later phases)

Party, story dialogue, leaderboard and duel rows, the stick-figure athlete picker, other people's profiles, and coach
portraits on the coach list and coach page (the coach page is held by `coach-store-v1`).
