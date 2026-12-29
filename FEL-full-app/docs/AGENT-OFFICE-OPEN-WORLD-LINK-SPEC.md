# Agent office: name tags, FEL-quality bodies, and the open-world link

Owner, 2026-12-28, 4:37 PM PT: *"Give them name tags. Let their models be as good as our FEL models."*
Owner, 4:38 PM PT: *"Have it connected to our open world."*

The agent office is the agent yard from pull request #946 (`docs/AGENT-YARD.md`): the fleet standing at desks east of
the Venice hub's town, on the owner-only page `/owner/agent-yard`. This pass adds three things to it.

## 1. Name tags

- Every agent gets a floating name tag with its **full real name**, for example "Lead Assistant" rather than "Lead".
  The names come from a display-name map in a new file, `lib/agents/agentDisplayNames.ts`. The ids and names in
  `lib/agents/fleet.ts` are not renamed, so nothing that keys on them changes. An agent with no map entry keeps its
  roster name; a lane worker keeps the name git gave it.
- The tag is the existing nameplate, restyled: same dark plate with light text (the plate guard in
  `scripts/probes/agent-yard/shot.mts` still holds), billboarded about the vertical, with the name drawn large.
- **Readable from the default raised camera.** The tag grows with its distance from the camera, so its size on screen
  stays about the same from the raised view as from close up, within a floor and a ceiling.
- **Age in the corner.** The top-right corner shows how long ago the agent's newest commit landed, from
  `facts.lastCommitMs` against the survey's clock: `12m`, `3h`, `2d`. An agent git has not seen shows nothing there.
- **State.** There is no separate state mat in the yard, so the existing state stripe down the plate's edge stays the
  state readout, beside the lamp and the posture.
- Under the name, the status line stays as it is.

## 2. Bodies at FEL quality

- The low-detail primitive figures are replaced by FEL's finished player bodies, **hero-one** and **cast-one**
  (`public/models/players/`), loaded through the same glTF loader, skeleton (22 joints) and PBR materials, and finished
  with the same `finishHeroOne` pass the modes use. The two bodies alternate across the roster so the yard is not one
  clone repeated.
- **No likeness files.** `owner-one` and every `elijah-*` file are never loaded; a new test holds the URL list to
  hero-one and cast-one.
- **Family-safe:** the bodies wear their own made kit, unchanged.
- **Detail by distance.** Each agent has a near copy (LOD2, about 19k triangles) and a far copy (LOD3, about 8k). Only
  one is drawn at a time, chosen by distance from the camera with hysteresis so a body on the line does not flicker.
  Geometry and materials are shared between copies of the same file (each copy is an instance of one loaded container).
- **Posture.** The skeleton is posed from the same pure `agentPose.poseAt` rules as before: lean, head, arms, breathing.
  A frozen state (offline, blocked) is posed once and then left alone.
- **Fallback.** The primitive figure stays until its FEL body has loaded, and stays for good if the model fails to load.
  The desk and lamp are unchanged.
- **Budget.** The yard today is 84 draws of the scene's 96. A finished body is several draws (one per material), so the
  yard's draw count will rise; the new budget test computes the expected count from the detail levels, and the probe
  measures real draws and frame time. If the measured cost is over the old budget, the report gives the real numbers.

## 3. The open-world link

**About the spec that was named.** OPEN-WORLD-SPEC version 88d02e39 is the SHA-1 of
`/workspace/fel-specs/OPEN-WORLD-SPEC-2026-11-20.md.bak-pre-am1-1158`, an early draft from before the first amendment.
Its switch, `world.openWorld` / `WORLD_OPEN_WORLD_ENABLED`, was never built: no file in the repository reads it, and
`lib/adventure/world/openWorld.ts` does not exist. So the link cannot sit behind that switch, and it gets its own.

**The switch.** The server-only `AGENT_OFFICE_DOOR_ENABLED` (only the exact value `1` turns it on), in
`lib/agents/agentOfficeDoor.ts`. The owner page reads it after `requireYardOwner()` and passes the boolean through the
loader to the stage. The address cannot turn it on, and the doorway links carry no switch. Default **off**. No existing switch default
changes.

**The doorway.** Modelled on the city's service doors (`cityServices.ts`, `cityServiceLinks.ts`: a lit doorway, a
walk-up ring, a card that opens the real page, and a way back) and the Coast's door (`coast/door.ts`: hrefs carrying
`?from=` and `?spot=`).

- **Location.** The yard's gate, where the path leaves the hub on the town side
  (`yardGate()`, about x 150, z −30), on ground the yard already lays (the path starts at x 148). Nothing of the
  shipped hub moves.
- **Transition, open world to office.** Standing in the walk-up ring at the doorway, the card offers "Agent office".
  It opens `/owner/agent-yard?from=world&spot=agent-office-door`, which puts the walker at the gate facing the ranks.
  The page keeps its own owner gate (`requireYardOwner()`), unchanged: a player who is not the owner gets the same 404
  as today.
- **Transition, office to open world.** Inside the office, a doorway at the gate offers "Back to the open world", which
  returns to the world route with `?from=agent-office&spot=agent-office-door`, landing beside the doorway.
- **Agents walking between the two.** An agent's route is a polyline: its station, the aisle to the path, along the
  path to the gate, and out through the doorway; the reverse on the way back. The route is pure data
  (`officeRouteFor`), so agents can be walked along it by any host.
- **Where it is placed.** The doorway is built by new files and mounted by the owner yard stage, which already builds
  the Venice hub prototype and mounts the yard into it. No Venice or dunk file is edited, including
  `veniceBoardwalk.ts`, `veniceSurroundVisibility.ts` and `courtLocations.ts`. Putting the doorway into the shipped
  player world (`/play/venice` or `/play/city`) would mean editing that world's own stage, and is left for a later
  pass with the owner's GO.
- **Frame budget.** With the switch off nothing is built and nothing is loaded. With it on, the doorway is one merged
  mesh (one draw) and the card is page UI.

## 4. Tests

New files only: `lib/agents/agentNameTag.test.ts` (tag text, display names, age, sizing by distance),
`lib/babylon/agents/agentFelLod.test.ts` (detail-level choice, allowed model files, budget count) and
`lib/agents/agentOfficeDoor.test.ts` (switch default off, hrefs, routes). No existing test file is edited.
