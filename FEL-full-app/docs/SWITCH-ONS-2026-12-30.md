# Switch-ons, 2026-12-30

Owner, 2026-12-30 (chat): *"I'd rather have changes switched on, look at the Claude chats and see if there's anything built out that's switched off and switch it on."*

102 switches are on for every player, through one list: `lib/feel-panel/shipOn.ts`. Constants and knob defaults stay 0. Taking a line out of the list brings back the game as it was. On `lane/workout-moves`, on top of `lane/finish-release` (a049c921b).

Read as: finished, tested in code, and not money, law, age, health or an account. **Most have not been seen on a phone.** The hints in the feel panel still say so.

## Moving through the city

- `traverse.climb`: Climb: a ledge in reach is caught and climbed in the hub and the city
- `traverse.vault`: Vault: a jump press at a run goes over a low thin obstacle
- `traverse.superJump`: Super-jump: stand still, hold dash to charge, jump to let it go
- `traverse.hoverBoard`: Hover board: the city board floats, boosts on dash and glides off a ledge

## The city

- `city.peopleReact`: City people: they glance, turn to you, step aside and cheer when you come near
- `city.peopleRemember`: City people: the named ones remember you on this device, after a reload too
- `city.peopleGreetLines`: City people: a greeting is a short line over the person too
- `city.peopleReputation`: Living world: city people are warmer where a place knows you, read from Reputation
- `city.worldEvents`: Living world: World Events turn up in the city, short heroic and mentor moments where someone needs a hand
- `city.dressKit`: City: a dressed district is drawn by the dressing kit, Floodlight Hill included when its own switch is on
- `city.dressCrossroads`: City: Crossroads Court is dressed, with lanterns, a compass in the paving, stalls and awnings
- `city.dressAll`: City: every district that has a dressing spec is dressed by the kit, all twelve
- `city.dressRooms`: City: a room you go into gets its dressing, such as banners, a wall band, lamps, plants, a bench
- `city.districtDressed`: City: Floodlight Hill is dressed, with streets, concourses and venue entrances
- `city.lifeTime`: Lanternside: the city clock lights the day (morning, midday, evening, night) and the regulars keep daily routines

## Reputation and rivals

- `rep.reputation`: Reputation: places get to know you from accepted games, training and city errands, counted on this device
- `rep.rivalries`: Reputation: city rivals with a head-to-head record, heat and a rematch offer
- `rep.card`: Reputation: the card on Train with your step, the way to the next one in words, and your rivals
- `rep.hype`: Living world: Tournament Hype builds toward the next big game at a venue, in words, posters and what people say

## Sound

- `audio.districtAmbienceOn`: City: each district has its own ambience, crossfaded at the borders
- `audio.weatherSoundOn`: City: rain by the ground and muffled in a room, gusts and soft far thunder
- `audio.cityRadioOn`: City: the soundtrack is heard at the radios and fades with distance
- `audio.p6PlantWeight`: Phase 6 audio: plant and takeoff footstep weight on wood and asphalt
- `audio.p6CutSqueaks`: Phase 6 audio: sneaker squeaks tied to cuts, stops, and pivots
- `audio.p6RimNetSfx`: Phase 6 audio: distinct swish, rim-in, rim-out, and backboard sounds
- `audio.p6CombatLayers`: Phase 6 audio: layered combat impacts and telegraph release cue
- `audio.p6CrowdMusicDyn`: Phase 6 audio: smooth crowd swell and hysteresis dynamic music
- `audio.p6MixPhoneOrder`: Phase 6 audio: mix hierarchy, phone translation, and quiet UI bus

## Places

- `env.ambientBeds`: Sound beds for each place: waves and gulls on the beach, a distant crowd by the boardwalk, wind on the heights, birdsong and a brook in the garden
- `env.storyStorm`: The storm gathering at the Stormside Courts gate after Chapter 1

## The Coast

- `coast.rideRule`: Coast zone: riding — off (0) / its creature stage decides
- `coast.wayfinding`: Coast zone: the mini-map and your quest goal
- `coast.richGround`: Coast zone: richer ground colour, paths and more dressing
- `coast.assetDetail`: Coast zone: detailed houses, boat, deck lanterns and sports markers
- `coast.creatureAware`: Coast zone: the creatures notice you
- `coast.seaGlass`: Coast zone: twenty pieces of sea glass to find
- `coast.richSound`: Coast zone: a sound for each event, and birdsong under the palms
- `coast.events`: Coast: three small things to do turn up (tidy the beach, light the sandbar, show the lookout)
- `coast.ground`: Coast: the named places, walk lines and anchors are handed to stories, events and roaming that ask

## Travel

- `travel.poses`: Flying: the body has its own hover, cruise and bank
- `travel.whistle`: Lanternside: whistle in the air and your partner flies with you or carries you

## Fights

- `combat.bars2`: Fights: the shared health, energy and guard bars, the boss bar and the bars over hurt or locked enemies
- `combat.feel`: Fights: capped hit-stop (up to 90 ms) and five-shape readable enemy telegraphs with 150 ms warning rim
- `combat.ultimates`: Fights: special (heavy with the stick pulled back), finisher (heavy on a low staggered foe) and ultimate (heavy at a full meter, once a round)

## Story skills

- `advSkills.trees`: Story skills: a skill tree for each of the 8 elements, opened from the story pause screen, and owned skills change your casts a little

## Free roaming

- `advRoam.encounters`: Adventure roaming: small groups of restless foes may turn up out of sight in a world, to restore or to walk away from
- `advRoam.challenges`: Adventure roaming: challenge circles stand in a world, four kinds, played with your partner

## Progress

- `progress.focusGrade`: Progression: the Teammate grade (3v3) and the Form grade (1v1, dunk contest, 3-point) on the end card
- `progress.challenges`: Progression: daily and weekly challenges on the end card of hoops and dunk games
- `progress.playerCard`: Progression: the player card under the hoops builder
- `progress.yearGrid`: Progression: the year grid, monthly hours and target countdown on Train

## Tournaments

- `tourney.solo`: Tournaments: the solo tournament card on Train, the draw, and the end card counting a bracket game
- `tourney.reputation`: Tournaments: a tournament won counts once at its venue through Reputation

## Screens

- `ui.p7PurpleGlass`: Phase 7 UI: purple frosted glass menus, shelf, profile, and coach dashboard
- `ui.p7ReadableFloor`: Phase 7 UI: readable text and tap target floor on splash, Arena, Studio, and Mirror
- `ui.p7PlainWords`: Phase 7 UI: plain everyday words for duels, Lab Credits, and game families
- `ui.hudSafeZones`: Phone upright: hint lines and the boost gauge drawn above the touch controls
- `ui.placeholderSweep`: City names drawn with no working-note tag at either end
- `ui.pauseSheet`: Pause shows one menu, Resume / Restart / Quit to games
- `ui.sanctuaryHintLift`: Sanctuary on a phone: the walk-up hint line above the buttons

## Light and looks

- `look.p5KeyLight`: Phase 5 key light per time of day (0 off / 1 on)
- `look.p5ContactGround`: Phase 5 grounded contact shadows (0 off / 1 on)
- `look.p5SkyHaze`: Phase 5 cohesive skies and distance haze (0 off / 1 on)
- `look.p5CourtSurfaces`: Phase 5 court and floor surfaces (0 off / 1 on)
- `look.p5NightArena`: Phase 5 night arena lighting (0 off / 1 on)
- `look.ringChevronFit`: Player badge: the pointer under it drawn whole
- `look.phoneFeetPoolStrong`: Phone: a darker, slightly wider shadow pool under each player

## Venues

- `venue.p5LivingArena`: Phase 5 living arenas (0 off / 1 on)
- `venue.veniceGroundV2`: Venice: weathered park slab and sand
- `venue.veniceMinimapPaths`: Venice mini-map: the bike path, the boardwalk row and the walking routes drawn

## Hoops

- `hoops.handChangeSmoothOn`: Smooth carry-led hand changes
- `hoops.contactReactVariedOn`: Varied direction contact reactions
- `hoops.swatLiveBoardOn`: Swats go straight to live rebound
- `hoops.threePtSkillShotOn`: Three-point contest skill shot rule
- `hoops.rimNetFeelOn`: Distinct rim, backboard and net response
- `hoops.shotBodyFeelOn`: Aligned release frame and planted feet in 1v1 and 3v3
- `hoops.shotEntryMatch`: Shots: a shot clip starts where it matches the body
- `hoops.rivalChaseAroundBody`: 1v1 rival: chase a loose ball round a body in the way

## Movement

- `anim.polishLand`: A foot that lands: slides in at the speed of the clip (0) / slows as it comes down
- `anim.popGuard`: Bone pops: drawn as they come (0) / one frame jumps eased out after every layer
- `anim.cleanClipsOn`: Clips cleaned in Blender: as before (0) / the cleaned ones

## Arena

- `arena.soccer3v3Tab`: Arena soccer 3v3 on a tab of its own
- `arena.bodyLod`: Arena soccer 3v3 bodies at a phone cost

## Nexus Studio

- `studio.playHere`: Studio: Play here, the mode runs over the 3D view and takes edits live
- `studio.touchGizmo`: Studio: thumb-sized move, turn and size handles on a touch screen

## Nexus Studio

- `made.testPad`: Nexus Studio: the test pad for multiplayer made games (players, seat bots, a local player 2, the bot match check)

## In-game display

- `hud.strayIconFix`: Player badge: no basketball outside the hoops games, no badge without its ring
- `hud.evoChipCompact`: Hoops: your form chip as one small pill in play
- `hud.shortDefenceHint`: 1v1 defence hint: the short line with no button names

## Touch controls

- `touch.hideHollowSlots`: Phone: an unused button or stick socket drawn as nothing
- `touch.hideWalkHubDpad`: Phone, walk-only places (Venice, the Coast, the city, the Sanctuary): no d-pad
- `touch.tagsInside`: Phone: HOLD / HOLD UP / TAP ON written inside the button

## Look of things

- `art.inkDaylightSoft`: Daylight places: a thinner slate outline with no purple cast
- `art.kitSeamFix`: Clothes: one more ring of hidden skin under close cloth, at the shoulder and hip seams
- `art.duelRivalClean`: Storm Duel rival: no bands hung on the body, a thin outline

## Characters

- `chars.builderTabs`: Studio: one tool row on every tab with Undo, Redo and Reset this tab, plain words, height in words

## Closet

- `closet.stageV2`: Closet stage: soft shadow under the feet and the fabric light
- `closet.outfitSwing`: Outfits: coat tails and sashes swing on their own chains

## Mirror

- `mirrorLoop.captureGuide`: Quick Screen: the frame guide, the four set-up checks and the match-last-time outline on the camera stage
- `mirrorLoop.rescreenReveal`: Quick Screen results: last time against today, front, side and back, with each measure and its trust
- `mirrorLoop.winsFocus`: Quick Screen results: up to 3 wins and 1 to 2 next-focus cues in plain words
- `mirrorLoop.planLinks`: Train: each change of the last check with the plan block that targeted it, and the next focus in the plan

## Tried on, and taken back

All 114 candidates were switched on and the whole unit suite was run (39,463 tests), then each suspect alone:

- `anim.polishCarryOn`: fingers go into the ball and the rim. `anim.polishKnee`: a planted foot slides 5 cm.
- `advWin.*` (posture, auras, knockback, finishers, air follow): with auras on, a boss's weak point does no damage until its aura is gone; together the rest let a boss skip a phase and shift the online battle test. They change how a story fight is won, and nobody has played them.
- `art.growthReads`: garden bodies fail to build as one mesh.
- `ui.p7ClearResultsEmpty`: the results screen loses its first button's focus when there is a prize to claim.
- `hoops.shotOdds3v3`: works, but narrows the 3v3 green window by about a fifth. A harder game is your call.

## Stays off, and why

- **Yours to decide (money, law, age, health, online with strangers):** every payment, store, coach-pay and payout switch; `rewards.*`; face scan; teen bands; coach live video; `mirrorLoop.nutritionLog`, `capturePixels`, `strainMap`, `athleteBrain`; `net.*`, `crew.*`, `city.presence`; `train.groupSessions`; `prq.casualOn`; `ui.p7MeAndShop` (moves the shop door); `ui.p7First60Onboarding` (what a signed-out visitor may play). `docs/SWITCH-ON.md` and `docs/SWITCH-ON-SESSION.md` hold the steps.
- **Words you have not read:** `advStory.chapter2Polish`, `advStory.sideStories`, `story.ch3`, `progress.unlockWords`.
- **You asked to see it first:** the new bodies (`art.heroOne`, `art.castOne`, `art.ownerOne`), the dunk moves (`hoops.dunkNoTurn`, `anim.spinBodyOn`, `whole*`, `anim.hangTurn`, `rigExtras`, `captureMovesOn`), homes (`homes.*`: once the bed and the chair are fixed), `world.*`.
- **On its way in another lane:** closet tabs, faces, shading and rigging (`lane/art-on`, `lane/join-17`), strikes and dodges (`lane/fight-moves`), crowds and lock-on (`lane/lock-swarm`), the wall-run, the grapple and the `v2` looks (on `main`, not here).
- **Not built or known to be worse:** `hoops.fiveOn`, `combat.clipStingers` (no clips), `gpu.*` (tints break), `art.bakeSanctuary` (darkens the meadow), `coast.prewarmLate` (slower), `hoops.hipSteerAllLoopsOn` (slides more), `worlds.proving` (grey boxes).
- **0 is the newer behaviour:** the dice switches, `hoops.stickSprintFallback`, `story.showDraftTags`, `hud.mcSubsWithVoice`.
- **Two answers to one question:** `combat.bars`, `react`, `lockHud`, `energy`, `cutins` draw over `combat.bars2`, `feel` and `ultimates`, which went on. Pick one set.
- **Phone speed (`perf.*`, `art.env*`):** need a phone in the hand; some remove effects.
