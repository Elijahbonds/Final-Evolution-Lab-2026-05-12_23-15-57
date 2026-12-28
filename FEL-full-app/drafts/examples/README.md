# Nexus request examples (drafts, not content)

Two hand-written replies of the kind a FEL Hub agent gives when the owner asks for an addition (docs/NEXUS-HUB.md). No model
wrote them. They are **drafts**: nothing here is published, approved, listed or loaded by the game. They are not in
`lib/nexus-studio/published/index.ts` or `lib/nexus-studio/madeGames.ts`, and `scripts/nexus-hub-request-tests.ts` fails if
that changes.

- `hub-venue-restyle.reply.md`: a night beach look for the Volleyball venue.
- `hub-made-game.reply.md`: a small Target Attack game.

Check one, and write the draft the Studio can import:

```
npx tsx scripts/nexus-hub-request.mts drafts/examples/hub-venue-restyle.reply.md --out /tmp/night-beach.nexus.json
```

Or paste the reply into the Studio: AI builder, "Paste from Hub".
