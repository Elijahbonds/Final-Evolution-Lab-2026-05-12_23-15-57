# The agent yard, dressed (`lane/hub-yard`, 2026-12-30)

Phase 1 of the agent hub plan (`docs/PLAN-AGENT-HUB-10PHASE.md`, on `lane/hub-plan`). The owner: "Make it look good too."

**What it is.** The owner-only agent yard was three flat coloured rectangles. With the switch on it gets the game's own
code-made sets: brick paving under the ranks and down the path, grass and sand round it, palms down both sides,
cypresses along the back, flowering trees at the gate, and street furniture (lamps, benches, bins, bollards at the gate,
a fence at the back, a bus shelter on the path). It is the first place the nature and street sets are used outside
their test scene.

**Switch.** `art.yardDressed`, ships **0**. To look without switching it on: open `/owner/agent-yard?dressed=1`
(that visit only; the page is owner-only).

**Picture.** `docs/handoff/hub-yard-film/1-computer-old-beside-new.jpg`: from above, among the ranks, and walking in from
the town, taken from the real page. Computer build only: the yard's page always builds the computer version.
The rig draws in software, so colours on a real screen may differ a little.

**Cost.** The dressing is one ground plus one draw per kind of plant or furniture per distance: 36 draws at most, under
90,000 triangles (a test holds both). Texture read on the page: 109 MB dressed against 88 MB before, so about 21 MB more.
**Not measured:** frame time on real hardware. The page's own draw counter read lower with the dressing on than off
(111 against 271), which I cannot explain and do not trust.

**Tests.** `lib/agents/yardDress.test.ts`, 10 tests: off builds nothing and leaves the floor alone; the plan is the same
every time; paving, grass and sand shares always add to one; nothing solid stands on any station the ranks can fill, in
the gate, or where the walker is put; the old floor is hidden and comes back on dispose.

## Flags

- **Two guards widened:** the nature and street sets' "no outside importer" tests now name these three yard files as the
  only allowed importers. No player route imports them.
- **A second way to see it:** the `?dressed=1` address, because the feel panel is not open on that page.
- **New numbers, `[TUNE]`:** ground margin 10 m, gate clearance 3.2 m, ground lift 1.2 cm. No existing feel number changed.
- `assumption:` planting stands outside the yard's walkable rectangle so it can never block a body.
- **Base:** sits on `lane/rich-street`, which sits on `lane/rich-nature`. Merge those first.

## Seen while here, not fixed (later phases)

- Several agent bodies stand in a T-pose in the close view. That is today's yard, on both halves of the sheet.
- The town beside the yard is still plain purple blocks and the sky is flat orange.
- Agents do not move. Phase 2.
