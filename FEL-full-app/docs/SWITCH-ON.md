# Switch on, 2026-12-30: every on/off switch that still ships at 0

The owner, 2026-12-30: **"Let's get what's built switched on"** (as the coordinator passed it on). Lane `lane/switch-on-2`,
read on `70db65468`. 283 knobs in `lib/feel-panel/knobs.ts` ship at 0; 5 of them are plain numbers (last table), so
**278 are switches**. Each reason comes from the knob's own notes, `docs/FEEL-PANEL.md`, `docs/OWNER-DECISIONS.md`,
`docs/PASS-LEDGER.md` and its tests. `assumption:` where two groups fit, the more careful one was taken.

| Group | Switches | What happens |
|---|---|---|
| A, wave 1 | 24 | Basketball, the display in a game, sound. **On since 2026-12-30** (what it measured is under the wave's table). |
| A, wave 2, the app half | 27 | Menus, app pages, outfits, training, rewards, crews. **On since 2026-12-30.** |
| A, wave 2, the rest | 69 | City, story and worlds, on `lane/switch-on-world`. Built and tested, better on paper. |
| B | 79 | Stays 0: the owner's word, another lane, a server, money, or a locked mode. |
| C | 49 | Stays 0: measured worse, replaced, or a test aid. |
| D | 30 | Stays 0 for now: something is missing, named in its row. |

**Group A is a list to look at, not a promise.** Built and tested, but most of it was never seen in a real game
(`docs/PASS-LEDGER.md`: "nothing in this ledger is proven until a row says so"). Each one is looked at first; one that
looks or measures worse moves to C or D with its reason.

## A, wave 1: basketball, the display and sound

| Switch | What it does, and what the notes say |
|---|---|
| `hoops.handChangeSmoothOn` | A crossing starts from the arms as drawn: 55° in one frame became 25° at most. Weighed against this week's `anim.takeBallOn` and `anim.dribbleArmOn`. |
| `hoops.contactReactVariedOn` | Three contact reactions (front, left, right) instead of one, arm turn held to 25° a frame. |
| `hoops.swatLiveBoardOn` | A swat is a live rebound at once, not after 0.9 s. |
| `hoops.rimNetFeelOn` | Swish, rim in, rim out and glass each look and sound their own way. On instead of `audio.p6RimNetSfx`. |
| `hoops.shotBodyFeelOn` | The ball leaves on the clip's release frame and stays in the hand till then; planted feet slide less. Known: the foot hold slows a striding body for one frame only. |
| `hoops.apexRecheckOn` | 1v1: a defender who gets under the rim after your take-off is dunked on. |
| `hoops.camFlipOn` | 1v1: the camera goes round to the new offence instead of cutting. Pair with the next one and with `hoops.cam2kHigh`. |
| `hoops.camDunkHoldOn` | 1v1 and 3v3: the camera holds one framing through a dunk. |
| `hoops.threesDeck` | 3v3: the phone's four buttons change with the play, as in 1v1 (POST UP, SIT DOWN, STEAL, CHARGE, BOX OUT; GLASS in SCREEN's place within 4.5 m of the rim), and the pass fake on every device. The owner's click, 2026-12-31. |
| `hoops.cam2kHigh` | The high camera stands behind the play instead of swung to the sideline. Pair with the upright one. In 3v3 a phone held upright keeps the swing: from behind, six players were drawn 41 % smaller. |
| `hoops.highCamUprightPreset` | A closer, lower 1v1 camera on an upright phone. The owner asked for it "to try side by side". |
| `hud.strayIconFix` | No basketball badge outside hoops, none without its ring. |
| `hud.evoChipCompact` | The form chip as one small pill in play. |
| `hud.shortDefenceHint` | The 1v1 defence hint fits an upright phone; the long line was cut off. |
| `ui.hudSafeZones` | Hint lines and gauges stand above the touch controls on an upright phone. |
| `touch.hideHollowSlots` | Unused touch buttons are drawn as nothing, not as dashed rings. |
| `touch.tagsInside` | HOLD and TAP ON are written inside the button. |
| `look.ringChevronFit` | The pointer under the player badge is drawn whole. |
| `look.phoneFeetPoolStrong` | A darker pool under each player on a phone, no added draw. |
| `audio.p6PlantWeight` | Steps with weight on wood and asphalt. Its perfect and early layers have no caller yet. |
| `audio.p6CutSqueaks` | Shoe squeaks only on cuts, hard stops and pivots. |
| `audio.p6CrowdMusicDyn` | The crowd swells instead of stepping. |
| `audio.p6MixPhoneOrder` | Voice over effects over crowd over buttons; a limiter. The loudness target is unmeasured. |
| `audio.p6CombatLayers` | Layered hit sounds in the fights. Must not reach Karate Endless. |
| `hoops.threePtSkillShotOn` | 3-point contest: in the green goes in, outside misses, no dice. Open: a random presser scores 16.0 % against a 15 % bar. |

**What wave 1 measured** (all 24 together beside the build of 2026-12-30 before them, same seed and buttons):

| What | Before | All on |
|---|---|---|
| 1v1 phone, whole frame, two pages taking turns | 1 | 1.029 (+2.9 %; the bar is 5 %) |
| 3v3 phone, the same | 1 | 1.002 |
| 1v1 phone draws, median (most) | 86 (95) | 84 (87) |
| 3v3 phone draws, median (most) | 180 (185) | 179 (186): the two bouts play out differently, nothing is added |
| 3v3 on a phone held sideways, whole frame | 1 | 0.990 |
| 3v3 sideways draws, median (most) | 187 (202) | 204 (206), brought down after the first film (below); the limit is 208 |
| 3v3 sideways meshes, median (most) | 73 (81) | 82 (84); the limit is 98 |
| 1v1 arm turn in one frame, most, over 40° | 58°, 6 times | 42°, 4 times |
| 1v1 body turn in one frame, most | 18° | 14° |
| 1v1 toe slide while planted, 90 % | 7.3 cm a frame | 8.4 cm a frame: not better, the bouts differ (the switches one by one read 6.8 to 7.5) |
| 1v1 upright phone, the player's height on the screen | 15 % | 22 % with the ball, about 14 % on defence |

**After the first film** (the coordinator's four points, 2026-12-30; all only with `hoops.cam2kHigh` on):

- **Your own player stays whole, 1v1.** His body, reaching 0.66 m each way, and the ball while he holds it, stay inside a 5 % margin at
  every one of 609 spots on the half court, on an upright phone, a phone on its side and a computer, and on eight sprints through the
  real camera (`lib/babylon/core/highOwnPlayer.test.ts`). In the recorded bout his body crossed the edge in 32 of 900 frames before
  and in 0 of 780 now.
- **You show on defence, 1v1.** The eye rises when the rival has the ball: 6.8 m on an upright phone (from 4.2) and 8.0 m on a wide
  screen (from 6.8), over 0.9 s, without turning. His head and shoulders show from 99 % of the spots upright (85 % before) and 98 %
  wide (90 % before). The rest are spots where the handler stands right on him. Price: he is about a sixth smaller while guarding.
- **The 3v3 message** stands beside the backboard (27 % across, 24 % down) in the view from behind, never over the players.
- **3v3 on a phone held sideways:** the beach props 36 m and more behind the baseline (a flag, a prop 4 m tall, far gulls) are not
  drawn in that one view (`lib/babylon/hoops/farBeachTrim.ts`). Draws 197, at most 199 (206 with them; 202 before the new view, limit 208); meshes at most 77. Whole frame 1.026.
- **1v1 cost again**, with the release line of today merged in, this branch's 51 switches off beside on in the same build: 0.997 of the
  whole frame; draws 84, at most 87 (off: 87, at most 95).

Baskets made in the recordings with all on: 6 in 1v1 and 5 in 3v3, every "in" call scored, the score moved each time.

**The locked modes, this build beside the one before it** (every bone, the camera, the counts, the sounds started and the words, frame by frame):

- **Dunk Contest:** the same in all 900 frames.
- **Dunk Duel:** the same as a second run of the build before in 898 of 900 frames, every bone in all of them; in the other two the car
  finished loading a frame apart. Two runs of the build before differ from each other more than that.
- **Physics Arena:** the same in every bone for 300 frames when both start on the same frame. Without that the rig started the two
  builds on different frames and the bones read different throughout; all 24 switches set to 0 changed nothing, so it was not a switch.
- **Karate Endless:** the build before gives two camera paths by itself (they part at frame 271, by 8 cm at most, and meet again). This
  build gives one of the two, to the last digit, for 330 frames. Knock-outs, hits, damage and health after 720 frames are the same.

**The same check on the final code** (the app half, the four camera fixes and the release line of 2026-12-30 merged in):

- **Dunk Contest:** any two runs, of either build, agree on every bone of 20 of the 22 bodies in all 300 frames. The other two differ
  between two runs of the build before as well (the order in which the costumes finish loading).
- **Dunk Duel:** a run of the build before gives the same bones as this one, frame for frame, when the costumes load in the same order.
- **Physics Arena:** both builds give the same two runs, depending only on the frame the rig starts on.
- **Karate Endless:** the same camera, enemy and next blow in all 120 frames, to the last digit, old build and new side by side.

## A, wave 2, the app half: on since 2026-12-30

The owner's own picks (question cards, `docs/OWNER-DECISIONS.md`).

| Switch | What it does, and what the notes say |
|---|---|
| `ui.v2MenuGlass` | Smoked-glass menus, cyan and gold. One of this and `ui.p7PurpleGlass`. |
| `ui.v2ArenaHubGlass` | The same in the Arena Hub. |
| `ui.p7MeAndShop` | One Me page and one shop door. |
| `ui.p7PlainWords` | Plain words for duels and Lab Credits. |
| `ui.p7First60Onboarding` | A free-game shelf for a signed-out visitor. |
| `ui.p7ReadableFloor` | Text and tap targets at a readable size. |
| `ui.p7ClearResultsEmpty` | One clear next step on results and empty screens. |
| `closet.outfits` | Whole outfits by style. An outfit is one merged cloth: 2 to 4 draws fewer on a phone than the starter kit (`docs/OUTFITS.md`), about 2,500 triangles more. |
| `closet.stageV2` | A shadow under the feet and light that shows cloth. |
| `mirrorLoop.winsFocus` | Up to three wins and two focus cues on an adult's result card. |
| `mirrorLoop.planLinks` | Each change beside the plan block that aimed at it. |
| `mirrorLoop.strainMap` | The muscle map and week summary on Train, from this device's own sets. |
| `mirrorLoop.athleteBrain` | Records and cues as linked points on Train. |
| `athleteBrain.records` | The bests in it. Needs the one above. |
| `rep.reputation` | Places get to know you, on this device; words only, no pay. |
| `rep.rivalries` | City rivals with a record and a rematch. |
| `rep.card` | The card for the two above, on Train. |
| `progress.challenges` | Daily and weekly challenges, words only. |
| `progress.playerCard` | The player card, private. |
| `progress.playerCardFigure` | A drawn figure on that card. |
| `progress.unlockWords` | Lists looks whose names the owner has not set. |
| `rewards.masteryBadges` | Placeholder names the owner has not set. |
| `progress.focusGrade` | A teammate grade and a form grade on the end card. |
| `progress.yearGrid` | The year grid on Train. |
| `crew.card` | A squad seen as a crew. Squads need their table; without it nothing shows. |
| `crew.identity` | A crew colour and emblem from fixed lists. |
| `crew.rivalry` | The crew's rivals. Needs the reputation pair. |

**Seen on a phone and a computer, today beside new** (`scripts/probes/visual-pass/sample-entry.tsx`: a made-up player's week written by
the app's own store code). What the pictures showed:

- The badge row did not wrap: four badges in one game pushed the card past the right edge of a phone. It wraps now.
- "Longest Court session session" said the word twice. Fixed.
- The smoked glass is quiet: a tint and an edge on the panels, a cyan and gold glow behind Store and the card shop. The pause screen was
  the same on both sides; since `lane/pause-glass` the same switch puts the glass on the pause card too, in every mode but the four locked ones.
- The whole outfits are under the Closet's "Wearables" button; nothing on the first screen says so.

## New words players see

Every line is ours. No health promise, no ad, no price that was not there before. The source file is named so a line is
changed in one place.

| Where | Words | Source |
|---|---|---|
| Bottom bar | "Me" for the profile tab | `components/shell/` |
| Profile, first row | "Edit Profile", "Settings", "Accessibility" | the new row on Me |
| Shop | the two doors "Store" and "Wallet" | `components/shop/unified-shop-door.tsx` |
| Profile, a new player | "Your stats will show up here", "Finish your first game to unlock highlights, badges, and weekly progress on your profile.", "Play a game" | `components/profile-v2/` |
| Play, signed out | "Play free", "Pick a game and play now", "Start playing right away with no account required. Sign in later if you want to save scores and progress.", "Play a free game now", "Free Quick Game", "Sign in to save progress" | `messages/en/shell.json`, `guestShelf` |
| Play, an open family | "Action fighting games: wave battles, 1v1 duels, and tournaments." and one such line for each family | `lib/ui/phase7/plainWords.ts` |
| Money words | "Lab Credits" for LC, "Total prize" for pot, "House fee" for rake, "Lab Credits entry" for stake, "Won (no-show win)" for forfeit, "Expired — missed deadline", "Your performance score & data rights" | the same file |
| Your reputation | "New here", "Seen around", "Regular", "Known", "Local legend"; "A good start on the way to ..."; "Losing never costs you anything."; "Kept on this device. It changes what the city says, never your stats or what you earn." | `lib/reputation/lines.ts`, `ledger.ts` |
| Rivals | Ace, Mako, Lux, Quill, Grit, Nyx, Halo, Dash, a line about each, the heat words "Just met" to "Red hot", 24 lines after a game, 12 rematch lines, 6 one-off lines | `lib/reputation/lines.ts`, `rivals.ts` |
| Challenges | "Challenges", "This week"; six daily and five weekly lines such as "Make 5 clean jump shots in 1v1"; "For practice. They pay nothing." | `lib/progress/challenges.ts` |
| Result card | "Teammate grade", "Form grade", "Helped", "To work on", "For you only. It pays nothing." | `lib/progress/focusGrade.ts` |
| Player card | "Player card", "Only you can see this card. It stays on this device.", "Let me share this card", "Sharing is for adult accounts. Your card stays on this device.", "Make your build to fill this card." | `lib/progress/playerCard.ts` |
| Your year of training | "Training hours a month", "Minutes trained today", "Next target": Tryout, Dunk showcase, Season opener; "12 days to your tryout"; "Your minutes and your target stay on this device." | `lib/progress/consistency.ts`, `components/progress/consistency-panel.tsx` |
| How to earn each look | "Looks change how you look. They never change how you play." and one line for each of 85 looks | `lib/progress/unlockWords.ts` |
| What you worked | the muscle names, "Worked hard", "Recovering", "Rested", "Log a workout", "Your workouts stay on this device." | `lib/mirror-loop/strainMap.ts`, `components/mirror-loop/strain-map.tsx` |
| Your plan and your last check | "Your plan worked on this in ...", "Not in your plan yet. Your coach decides what changes.", "Training builds your rep streak and your look. It never changes your player's numbers in the game." | `lib/mirror-loop/planLinks.ts` |
| Athlete Brain | "Your records, findings, notes and cues, and what each one is linked to.", "See it in 3D", "Best squat set: ...", "Built from what is saved on this device. Nothing is sent." | `lib/mirror-loop/athleteBrain.ts`, `brainPrs.ts` |
| Crew card | "Crew", "Crew standing", "Crew rivals", "Crew look", "Pick a color, an emblem and a home place. Nothing is typed.", "The crew look and standing are kept on this device only. Other members do not see them." | `lib/crews/lines.ts` |
| Outfits | Tip-Off Set, Wayfarer Coat, First Form, After Hours, Starter Kit | `lib/outfits/registry.ts` |
| 1v1 and 3v3, the pause and start card on a touch screen | the OFFENSE and DEFENSE lists in the touch deck's own button names, such as "SPRINT: push the LEFT PAD past its edge", "STEAL: tap it as the ball crosses over (hold it for a HAND UP)", "PASS: lean the LEFT PAD at a teammate and tap (swipe up = LOB, swipe down = BOUNCE)" | `lib/babylon/ui/touchHoopsLines.ts` |
| Every other unlocked mode, the pause and start card on a touch screen | the mode's lines in the touch deck's own button names, such as "DRIFT to fill BOOST · hold BOOST to burn it", "SWING starts it · SWING at the top for POWER", "tap BLOCK to step, double-tap to close in"; a move with no button is left out | `lib/babylon/ui/touchPanelLines.ts` |
| 3v3 on a phone (`hoops.threesDeck`, on since the owner's answer of 2026-12-31) | the buttons POST UP, GLASS, SIT DOWN, STEAL, CHARGE, BOX OUT, "↔ FAKE" on PASS; in the lists "swipe sideways = FAKE", "TRIANGLE (I) with the ball: PASS FAKE", "POST UP away from the block plants your foot: swing the LEFT PAD to PIVOT", "POST UP in the middle of a hard cut at a sprint = DRIFT, no speed lost" | `lib/babylon/ui/threesDeck.ts`, `touchHoopsLines.ts` |
| Football, the full slingshot meter | "SLINGSHOT READY" with the device's own button (L1 / LB, Q); on a phone "SLINGSHOT READY — SLING" and TRUCK becomes a SLING button till it is used (`touch.footballSling`, on since 2026-12-31, played by touch in the real mode) | `lib/babylon/ui/footballSling.ts` |
| Dance, the pad and keyboard list | "TAP", "FREE DANCE ON / OFF (SONG PICK)", "MATCH ON / OFF (SONG PICK)" where it said "ANSWER B / X / Y" | `lib/ui/controlsScreen.ts` |
| 1v1 on an upright phone | "STAY IN FRONT · STEAL ON THE CROSSOVER · HOLD TO TAKE CHARGE" | `lib/ui/defenceHint.ts` |

"Worked hard", "Recovering" and "Rested" describe how lately a muscle was trained in the player's own log; they promise nothing.

## A, wave 2, the rest: city, story and worlds (`lane/switch-on-world`)

| Switch | What it does, and what the notes say |
|---|---|
| `touch.hideWalkHubDpad` | No d-pad where nothing reads it (Venice, the Coast, the city, the Sanctuary). |
| `venue.veniceMinimapPaths` | The walking routes on Venice's small map; nothing added to the 3D scene. |
| `ui.placeholderSweep` | No working-note tag at the end of a city name. |
| `ui.sanctuaryHintLift` | The Sanctuary's hint line stood across the DASH button. |
| `art.kitSeamFix` | One more ring of hidden skin at shoulder and hip. Check it against the new skin cut. |
| `art.inkDaylightSoft` | A thinner slate outline in daylight. |
| `art.duelRivalClean` | Storm Duel's rival without floating bands, a thin outline. |
| `coast.wayfinding` | A mini-map and your quest goal on the Coast. |
| `coast.richGround` | Richer ground on the Coast. The Coast's row has room, it was never drawn on a phone. |
| `coast.assetDetail` | Detailed houses, boat and lanterns on the Coast. |
| `coast.postsInDeck` | Frees one draw on the Coast. |
| `coast.creatureAware` | The Coast's creatures notice you. |
| `coast.gulls` | Gulls over the Coast (a number: 0 to 16). |
| `coast.seaGlass` | Twenty pieces to find. |
| `coast.richSound` | A sound for each thing that happens on the Coast. Never heard. |
| `coast.ground` | Data only; the next one and the stories ask for it. |
| `coast.events` | Three small things to do on the Coast. The marker needs the draw `coast.postsInDeck` frees. |
| `venue.veniceGroundV2` | Weathered slab and sand in Venice. Row unchanged; the water's colour is a look call. |
| `travel.finds` | Sky rings, roof lanterns, ramp rings. Filmed by its lane, waits for one look. |
| `world.changeStory` | Your spells change World 1's open ground between chapters. Filmed. |
| `world.changeReact` | Changes act on each other. Filmed; goes with the one above. |
| `world.changeSoft` | Soft marks in Venice and the city: 1 is computers, 2 adds phones. |
| `env.storyStorm` | The storm over the Stormside gate after Chapter 1, as the story says. |
| `env.ambientBeds` | Sound beds for each place. Its lane left it for a listen. |
| `city.dressKit` | One kit draws every dressed district; Floodlight Hill comes out the same. |
| `city.districtDressed` | Floodlight Hill dressed. The city row is full (88.07 of 88 MB, no texture is added): sweep at the stop. |
| `city.dressCrossroads` | Crossroads Court dressed. One of this and `city.p5CrossroadsDress`. |
| `city.dressAll` | Every district dressed. Phone sweep owed at each stop. |
| `city.dressRooms` | The rooms you go into get their dressing: "the next thing a player would miss" (homes lane). |
| `city.peopleReact` | City people glance, turn and step aside. |
| `city.peopleRemember` | The named ones remember you, on this device only. |
| `city.peopleGreetLines` | A short line over the person. |
| `city.peopleReputation` | People are warmer where a place knows you. Needs `rep.reputation`. |
| `city.worldEvents` | Small heroic moments in the city. The owner kept its props on this one switch. |
| `rep.hype` | Words and posters before a big game. |
| `traverse.climb` | Climb a ledge. Stand-in clips; judge the picture. |
| `traverse.vault` | Vault a low obstacle. |
| `traverse.superJump` | A charged jump. Weigh against flying from the ground, which is on. |
| `traverse.wallRun` | Run along a wall. Stand-in clip. |
| `traverse.hoverBoard` | The city board floats. |
| `audio.districtAmbienceOn` | Each district its own sound. Never heard. One of this and `env.ambientBeds` in a place. |
| `audio.cityRadioOn` | Music from the radios, fading with distance. |
| `advSkills.trees` | A skill tree for each element. Names are drafts. |
| `advStory.sideStories` | Two short arcs in the hub, if their open slots read as finished; otherwise D. |
| `advRoam.encounters` | Small groups to restore between chapters. |
| `advRoam.challenges` | Challenge circles with your partner. |
| `advWin.knockback` | Knockback reads posture. The crowd lane measured it: 2 to 3 % easier. |
| `advWin.airFollow` | A launcher lifts an open foe for two air hits. |
| `advWin.result` | Every end goes in the light burst. |
| `advWin.hud` | Shows only the parts whose own switch is on. |
| `combat.lockHud` | Distance and combo text on the lock. "See it first" (crowd lane): a phone page is owed. |
| `look.p5KeyLight` | One clear key light. One of this and `look.v2LightRig`. |
| `look.p5ContactGround` | Grounding discs under props and people. |
| `look.p5SkyHaze` | One sky and haze per place. One of this and `look.v2SkyHaze`. |
| `look.p5CourtSurfaces` | Dojo planks and world surfaces. |
| `look.p5NightArena` | Floodlight pools at night. |
| `venue.p5LivingArena` | Benches, fences and seats round the arenas. |
| `city.p5CrossroadsDress` | Another dressing of Crossroads Court: one of the two. |
| `look.v2LightRig` | Time-of-day light and grounded shadows. |
| `look.v2SkyHaze` | A smooth sky and distance haze. |
| `look.v2PhoneAutoTier` | A phone picks lighter or fuller effects by its own speed. |
| `coast.v2BoardwalkLook` | Grain and depth in the Coast's and Venice's ground. |
| `combat.v2ArenaLook` | A wood floor and textured walls in the Storm Duel dojo. |
| `chars.builderTabs` | One tool row in the Studio tabs, with undo and reset. |
| `chars.heightOneSource` | One height, not two multiplied. Venice only. |
| `chars.rigSafeFit` | No band on a rival whose head joint is misplaced. |
| `anim.plantDownOff` | Exercise library: a kneeling leg is not planted, so floor moves stop dragging. The owner switches it on after before and after pictures. |
| `perf.lateDressing` | Free Run shows the course first and the scenery just after. It pops in; look at that. |
| `perf.ladderHoldBackoff` | The phone's quality stops see-sawing. |

## B: stays 0, on the owner's word or because of another lane

| Switch | Why |
|---|---|
| `ui.p7PurpleGlass` | The owner picked the smoked glass, cyan and gold (2026-12-30); only one can be on. |
| `tourney.reputation` | Not picked by the owner (2026-12-30). |
| `tourney.solo` | Not picked by the owner (2026-12-30). |
| `art.heroOne` | The new players. |
| `art.castOne` | The new players. |
| `art.rivalsOne` | The new players (21 opponents still to make). |
| `art.ownerOne` | The new players: the owner's own body. |
| `art.builderBar` | The new players' builder. |
| `art.closetClothes` | The new players' clothes. |
| `art.clothKnit` | On the owner's stay-off list; one look on a real graphics card first. |
| `art.muscleLayer` | With the new players; its words wait for the owner. |
| `art.partnersV2` | Waits for the first creature file; no mode calls it. |
| `anim.rigExtras` | The new players' fingers. |
| `anim.hangTurn` | The new players' hang. |
| `ui.stylizedShading` | Moves a skin 9 % on the football field; with the skin work. |
| `ui.phoneLight` | With the skin work, and a real phone first. |
| `hoops.dunkNoTurn` | The owner saw both and liked the turn: stays 0 for good. |
| `combat.modeStrikesV1` | The owner: built, off. |
| `combat.modeDodgesV1` | The owner: built, off. |
| `combat.swarm` | The owner: built, off. |
| `combat.swarmRoles` | The owner: built, off. |
| `combat.hordeTurns` | Karate Endless is locked. |
| `anim.spinBodyOn` | The Dunk Contest is locked. |
| `anim.wholeLobScoopOn` | The Dunk Contest is locked. |
| `anim.wholeAutOn` | The Dunk Contest is locked. |
| `dunk.realJumpPersonal` | The Dunk Contest is locked; it reads body data too. |
| `mqVenice.p1InputLedger` | Changes presses in the Venice dunk, which is locked. |
| `court.lotPartnerSkin` | Needs a partner's written consent. |
| `homes.account` | The owner has not answered yet. |
| `homes.visits` | Needs the party server put out again. |
| `homes.city` | 13.7 % of a phone's frame on that street; the promise is 5. |
| `world.one` | Counts `homes.city` and others as on, so it waits with them. |
| `world.changeShared` | Needs a party server setting. |
| `city.presence` | Online: needs the game server and a two-phone test. |
| `net.quickMatch` | Online with strangers, age-gated. |
| `net.predictLocal` | Online; a prototype. |
| `net.karateTogether` | Online; two pages would play two fights. |
| `net.brOnline` | Online; needs the game server. |
| `hoops.fiveOn` | There is no 5-on-5 mode to play yet; needs the server too. |
| `made.testPad` | The Studio is held by the owner. |
| `made.partyRow` | Online, and no made game is approved. |
| `homes.nexus` | The Studio is held by the owner. |
| `studio.playHere` | The Studio is held by the owner. |
| `studio.touchGizmo` | The Studio is held by the owner. |
| `train.groupSessions` | The screens are not there yet, and the video rule is the owner's. |
| `story.ch3` | A draft with open lines; the owner writes them. |
| `advStory.chapter2Polish` | Five draft lines the owner has not read. |
| `rewards.streakPtDay` | Money: moves when Lab Credits are paid. |
| `rewards.prqSplit` | The owner has not seen the split's words. |
| `rewards.scanOnlyRaises` | Changes who may build what; another lane's, on the owner's word. |
| `rewards.cardFrame` | Waits for the owner's answer on world spec 12. |
| `prq.casualOn` | The owner's yes says: after it has been tried on a phone. |
| `mirrorLoop.capturePixels` | Reads camera pixels. |
| `mirrorLoop.captureGuide` | Draws over the camera stage; stays with the one above. |
| `mirrorLoop.rescreenReveal` | Shows body measures of a saved check; a camera record. |
| `mirrorLoop.nutritionLog` | Shows nutrition. |
| `arena.soccer3v3` | The owner: off until lighter far players exist. The Physics Arena is locked too. |
| `arena.soccer3v3Tab` | The same. |
| `arena.bodyLod` | The Physics Arena is locked; no measured gain. |
| `anim.cleanClipsOn` | `lane/motion-on` has it. |
| `anim.polishCarryOn` | `lane/motion-on` has it. |
| `anim.polishLand` | `lane/motion-on` has it. |
| `anim.polishKnee` | `lane/motion-on` has it. |
| `anim.captureMovesOn` | `lane/motion-on` has it. |
| `crowd.forgeFront` | The owner parked it. |
| `art.skinScatter` | The owner flips it after a look on a real screen; +32 MB. |
| `perf.hordePhoneCrowd` | Karate Endless is locked. |
| `perf.hordePhoneSet` | Karate Endless is locked. |
| `perf.hordeFullNear` | Karate Endless is locked. |
| `perf.footballPhoneFx` | A visible cut on phones: the owner's choice. |
| `perf.golfPhoneFx` | A visible cut on phones: the owner's choice. |
| `perf.fieldPhoneFx` | A visible cut on phones: the owner's choice. |
| `perf.playPhoneFx` | A visible cut on phones: the owner's choice. |
| `pres.broadcastTonemap` | Changes the colour of all of live play: the owner's eye. |
| `world.lifeOn` | Drains worlds until the story heals them; "every world as today" was the owner's brief. |
| `world.coreByStory` | The city spec says Venice and the garden are never drained. |
| `coast.rideRule` | A travel rule; flying with a partner is on and took its place. The owner's call. |
| `hoops.ftDistNarrow01` | The owner chose the easier free throw. |
| `hoops.stickSprintFallback` | The owner turned it off on 2026-11-17. |

## C: stays 0, measured worse, replaced or a test aid

| Switch | Why |
|---|---|
| `audio.p6RimNetSfx` | One of this and `hoops.rimNetFeelOn`, which is on. This one swaps the recorded rim and glass for made-up tones and skips the net's and the iron's answer; the other keeps the recordings, gives each result its own loudness and pitch, and moves the net. |
| `hoops.blockDiceOn` | The old dice, kept for going back. |
| `hoops.stealDiceOn` | The old dice, kept for going back. |
| `hoops.aiBlockReactOn` | Measured worse: 0 blocks in 9 releases. |
| `hoops.reversePlantHold` | The old slide on a reversal. |
| `hoops.pnrFightFullOn` | Measured: no help. |
| `hoops.hipSteerAllLoopsOn` | Measured worse: a 3v3 bump slides more. |
| `hoops.stepRouteOn` | In 1v1 it is on already, at level 1, through `hoops.defFeet1v1On`. In 3v3 measured no better (10.15 against 10.18 cm a frame). Level 2 measured worse. |
| `hoops.steppingDefenceOn` | The same: on in 1v1 through `hoops.defFeet1v1On`. |
| `hoops.shotOdds3v3` | Measured worse: the rivals' scoring falls out of its band at every level (PRO 0.834 to 0.755 a possession). |
| `hoops.shotEntryMatch` | Measured: no gain with today's clips. |
| `hoops.aiRecoverRookie` | Measured worse: the rookie defended better than the elite. |
| `hoops.rivalChaseAroundBody` | Its bar was not met. |
| `anim.inertial` | Measured worse everywhere but in the modes that have it by `anim.inertialModesOn`. |
| `anim.popGuard` | Halves the pops but holds bones 40° off; the polish switches took its place. |
| `hud.mcSubsWithVoice` | The old way: words under a line you hear. |
| `venue.halfCourtCrowdCards` | The old flat people behind the rim. |
| `perf.phoneSockCast` | The old sock shadow. |
| `story.showDraftTags` | A review aid. |
| `gpu.webgpuBadge` | A test label. |
| `worlds.proving` | A test world of plain boxes. |
| `rewards.endCardProfileShards` | The owner had it taken off. |
| `venue.veniceCamCollide` | Measured worse: the camera jumped 3 to 5 m. |
| `perf.autoLod` | Measured worse: more draws; and the lighter bodies can be told apart. |
| `perf.autoLodRows` | The pictures failed; needs a new build of the light bodies. |
| `perf.poseClipShare` | Measured: does almost nothing. |
| `perf.mergeAfterFit` | Works only with `kit.bakedHide`. |
| `kit.bakedHide` | Baked for the old shoe; replaced by the skin cut before the first frame. |
| `coast.streamSliced` | Measured: no win. |
| `coast.prewarmLate` | Measured worse: it doubled the load's shaders. |
| `art.clothSway` | Replaced by `art.clothMove` on the sewn clothes. |
| `art.phoneKtx2` | Over the 1v1 memory row (161 of 156 MB). |
| `art.bakeSanctuary` | Measured worse: the meadow goes dark. |
| `art.envDecals` | Not clearly better in the pictures. |
| `art.envLod` | Measured: no gain. |
| `art.envOcclusion` | Measured: does not pay. |
| `look.phoneShadowFit` | A modest gain in one place. |
| `combat.bars2` | Every fighting mode has its own switch for it, all seven on. |
| `combat.ultimates` | The same: all seven on. |
| `combat.bars` | The Adventure already has the shared bars. |
| `combat.react` | More of the same sparks; `fx.hitsOne` replaced it. |
| `fx.heatOne` | Hardly to be seen, and a full-screen pass. |
| `ui.pauseSheet` | `ui.inGameKit`, which is on, took its place in the hoops modes. |
| `ui.heightSilhouette` | Measured worse: players 83 to 119 % of the frame. |
| `ui.clothingFabric` | Measured worse: cloth reads as a crumpled towel. |
| `ui.muscleDeformation` | Moves a hand 2.7 cm for something nobody could see. |
| `ui.phoneFullBodies` | Over the memory row (261 of 156 MB). |
| `rewards.shipSlot` | Data for a ship that is not built. |
| `cam.povBobM` | A moving horizon makes people sick; 0 on purpose. |

## D: not ready

| Switch | What is missing |
|---|---|
| `closet.outfitSwing` | The coat tails and sash ends draw as flat, rigid boards standing off the coat (`docs/OUTFITS.md`). The outfits are on without them. |
| `hud.v2UnifiedType` | Nothing calls it (`v2HudTypeProps` has no user), so on it would change nothing. `ui.inGameKit`, which is on, already sets the in-game type. |
| `anim.holdLast` | Never measured: the scripted player does not shoot. 1v1 and 3v3 hold the shot themselves, so it may do nothing now. Missing: one filmed shot, or its removal. |
| `anim.stopPlant` | Waits for the owner's GO since October; `anim.plantHandBackOn` and `anim.legReachOn` work on the same foot now. Missing: a measurement beside those two. |
| `venue.iblEnvV1` | Wired, never judged. Missing: one close picture per mood, and its phone cost. |
| `venue.stageLmV1` | Never measured. Missing: pictures of the fighting stages, and the download size. |
| `venue.freezeV1` | A speed lever nobody measured. Missing: one timed run. |
| `look.venueProbeTiers` | Real reflections on computers. Missing: its load time on a real graphics card. |
| `look.desktopPcss` | Softer shadows on computers. Missing: a real graphics card. |
| `combat.feel` | Ground marks in the true shape read far better. Needs work: its flash wraps the enemy in a yellow egg. |
| `combat.energy` | Another use of the heavy button beside the three supers that are on. Missing: a choice between the two. |
| `combat.cutins` | Hangs on `combat.energy`. |
| `combat.clipStingers` | No clip file exists yet. |
| `combat.lockFeet` | Needs its two clips (side step, step back). |
| `art.growthReads` | Creatures with faces and wings. Inside every phone row. Missing: the owner's look at its pictures. |
| `advWin.posture` | Foes in a crowd get 8 to 10 % harder. Missing: a try on bosses only. |
| `advWin.shield` | 7 to 23 % harder in a crowd. Missing: the same. |
| `advWin.ringOut` | No story arena has a ring. Missing: an arena. |
| `advWin.postureFinish` | Hangs on posture. |
| `traverse.grapple` | Its line is not drawn. Missing: the line. |
| `city.lifeTime` | Night is too dark on a phone. Missing: a lift, then the day parts looked at. |
| `city.weather` | Wet streets are too dark. Missing: a lift; one weather chosen. |
| `audio.weatherSoundOn` | Heard only with `city.weather`, so it waits with it. |
| `env.weatherWorld1` | Believable. Missing: which weather, the owner's choice. |
| `env.weatherVenice` | The rain needs one draw more than Venice's sideways row has. |
| `env.weatherSanctuary` | Missing: which weather, the owner's choice. |
| `env.timeOfDay` | Missing: which hour, the owner's choice. |
| `gpu.webgpuRoute` | No frame has ever run on it. Missing: a real graphics card. |
| `gpu.webgpuPhones` | Hangs on the route. |
| `perf.heroPhoneFile` | Nothing in play asks for that file today. Missing: a caller. |

## Not switches

| Number | Why it is 0 |
|---|---|
| `net.renderDelayMs` | 0 means "adaptive". |
| `hoops.jerk` | A tuned feel number (its lane suggests 900). |
| `dunk.landLeadSec` | The Dunk Contest is locked; measured worse. |
| `hoops.trapGapMinM` | A tuned number. |
| `kit.fitTightness` | The owner's slider; the sewn clothes took its place. |

---

# The earlier pass (2026-11-10): every switch that is off, why, and what turns it on

**Owner, 2026-11-10:** "anything that's turned off because it needs to be improved, let's improve it and turn it on."
Lane `lane/switch-on`. Read on `lane/finish-release` at `d394b11b`; rechecked after merging `84e9ef8c` (the dunk lane's #560).

Each switch is in exactly one class:

- **A. Off because it is not good enough yet.** This lane improves it to a written, measured gate and then turns it on.
  Every off value still restores the old behaviour exactly, with a test.
- **B. Off for a reason that is not quality.** Money or payments going live, legal or policy text, age or consent rules, an
  account or key the owner must create, a pending SQL table (`docs/PENDING-SQL.md`), a production environment variable, or
  an explicit owner decision. Listed with what turns it on and who does it. **Not flipped here.**
- **C. Not really off.** 0 is the newer behaviour, an A/B kept to compare, or a developer tool. Listed only.

Where I looked: every feel knob in `lib/feel-panel/knobs.ts` whose default is 0; every `process.env.*ENABLED*`,
`NEXT_PUBLIC_*` and `lib/flags.ts` switch, and `.env.example`; every code constant `X_ENABLED / X_ON / X_LIVE / X_READY /
X_BUILT = false | 0`; every "coming soon" / "opens soon" gate in `app/`, `components/`, `lib/`. Why each is off comes from the
comment at the line, `docs/`, `docs/OWNER-DECISIONS.md`, and the git log of the commit that made it off.

---

## 1. Class A, this lane's (in order of how many players see it)

| # | Switch | What it does | Why it is off | Status |
|---|---|---|---|---|
| A1 | `anim.inertial` (feel knob, `lib/babylon/anim/inertialize.ts ANIM_INERTIAL_ON`) | A clip change cuts to the new clip at once and the old pose's difference decays out (Holden inertialization), instead of a linear crossfade. | AF-1 (2026-10-28) landed it off to A/B it; never measured on before. | **Owned by gameplay-clean** (`lane/gameplay-clean-6`, coordinator 2026-11-10). This lane measured it, found and fixed three faults, and handed the work over: §6. Nothing of it is on this branch's head. |
| A2 | `anim.holdLast` (feel knob, `lib/babylon/anim/basketballTree.ts ANIM_HOLD_LAST_ON`) | The jumpshot holds its last frame while the shot state lasts, instead of wrapping (the wrap jumped 173°). | AF-11 (2026-10-29) landed it off to A/B it. | **Left off, routed to the hoops lane.** Its only effect is inside `basketballTree.ts`, which `lane/hoops-p05` is rewriting now. The hero's shot is a mode-owned hold in 1v1 and 3v3 (the tree's `shot_release` loop is overridden while the mode holds the jumpshot), and the rig's scripted player never shoots in a 14 s run (no shot clip in any 1v1 / 3v3 recording, knob on or off), so the rig cannot measure it. Not measured. |
| A3 | `NEXT_PUBLIC_WEBGPU` (`lib/babylon/core/createEngine.ts`) | WebGPU engine instead of WebGL2. | `TintMaterialPlugin` injects GLSL only, so every tinted avatar breaks under WebGPU. | Not attempted: the fix is a WGSL port of the tint plugin, and this machine has no WebGPU adapter to measure it on (software GL only). It is also a build-time variable (the owner's). Floor: unmeasured. |
| A4 | `NEXT_PUBLIC_IBL_SHADOWS` (`lib/babylon/scene/IblShadows.ts`) | Soft contact shadows from the sky light. | Cost: it voxelizes the scene and runs a pass every frame; a phone budget call. | Not attempted: a GPU cost cannot be measured on this machine's software renderer. Build-time variable (the owner's). |
| A5 | Face options "coming soon" (`lib/babylon/core/faceMorphs.ts FEATURE_WEIGHTS`, empty) | Eye shape, mouth, nose and all brows but Arched in the character editor. | The kit bodies carry seven face morphs; these need new baked morphs (CREATOR-PLAN phase 5). | Not attempted: baking morphs into the body files is model work (GATE 0, not this lane's). |
| A6 | `BOOTS_LIVE` (`lib/babylon/adventure/br/loot.ts`) | Boots spawn as loot in the Adventure bot battle royale. | The run speed does not read `speedMult` yet, so boots would do nothing. | Lowest reach: `/play/adventure-br` is unlisted (no player can reach it from the app). Not attempted; wiring speed into movement would also change every Adventure run's speed by PRQ band, which is in the owner's open Adventure decisions. |

## 2. Other lanes' switches (listed, not edited)

| Switch | Lane | What it does, and why it is off | Class |
|---|---|---|---|
| `dunk.preloadSet` | dunk | Loads the rival and onlookers during the intro. Off: they load between rounds. | A (dunk lane turning it on) |
| `dunk.landLeadSec` (0) | dunk | Landing crouch starts before touchdown. 0 = as shipped. | A (dunk lane) |
| `dunk.realJumpPersonal` | dunk | A verified adult's own best jump fills the take-off. | A (dunk lane); uses verified-adult data |
| `dunk.slamVariants` | dunk | Stick held at the slam picks REVERSE / TWO-HAND POWER. Off by the 2026-11-10 delegated call 1, then turned on by the dunk lane (#560, merged into release the same evening: default 1; `docs/DUNK-FLAGSHIP.md` §18). | on (dunk lane) |
| `cam.dunkFraming` | dunk | The dunk contest's camera fixes (QA 1–3, 8). | A (dunk lane) |
| the dunk landing | dunk | — | dunk lane |
| `hoops.blockDiceOn`, `hoops.stealDiceOn`, `hoops.aiBlockReactOn` | hoops | 1 puts back the old dice rolls / the AI's block wait. 0 is the newer "hand meets ball" rule (owner 2026-10-20). | C |
| `hoops.turnTrueArc` (0), `hoops.kickSec` (0), `hoops.cutSec` (0), `hoops.jerk` (0) | hoops | H3a's smoother turn, turbo kick, cut cost and jerk limit; H3a recommends 1 / 0.10 / 0.08 / 900. Off = as shipped. | A (hoops lane, `lane/hoops-p05`) |
| `hoops.reversePlantHold` (0) | hoops | A stick thrown back at pace slides the old way for the plant. | A (hoops lane) |
| `hoops.ftDistNarrow01` (0) | hoops | Free-throw green narrowed like a jumper. 0 = the full window (owner 2026-10-24). | C (owner's value) |
| `STRONG_HAND_RETURNS` (`core/StrongHand.ts`) | hoops | The ball goes back to the strong hand on its own. Off by owner decision 2026-10-20. | B (owner decision) |
| `OCCLUDER_FADE_OFF` (dunk, 1v1, 3v3) | dunk / hoops | Scenery between the camera and the player fades. Every other mode has it; these three wait for their lanes. | A (their lanes) |
| `lib/babylon/modes/baseballBat.ts` | bat | — | bat lane |
| `anim.inertial` and its sub-knobs | gameplay-clean (`lane/gameplay-clean-6`) | Inertial clip transitions. Measured and fixed here, handed over (§6). | A (gameplay-clean) |
| Screens of home, party, profile edit, /account, /store, the Train label, the Play shelf, `boot-splash.tsx`, the 3D canvas label | screen-fixes | None of their switches were edited here. | — |
| `lib/library/**`, authored clips | demos-fix | — | — |

## 3. Class B: not a quality question (the owner's, or another step's)

"Env" means a production environment variable: only the owner sets it (Firebase / Cloud Run settings), and a `NEXT_PUBLIC_`
one also needs a rebuild and deploy.

### 3.1 Money and payments

| Switch | What turns it on | Who |
|---|---|---|
| `VIRTUAL_PURCHASES_ENABLED` (coins, shards, season PRO, Studio credits, marketplace) | An 18+ check and a refund path per product (`lib/flags.ts` B10), then env `VIRTUAL_PURCHASES_ENABLED=1` and the per-product allow list | Owner |
| `COACH_STORE_ENABLED`, `COACH_STORE_PAYMENTS_ENABLED`, `COACH_STORE_LIVE` | The live Stripe key, the store terms, then env | Owner |
| `COACH_CONNECT_PAYMENTS_ENABLED`, `PAYOUTS_ENABLED`, `STRIPE_TAX_ENABLED` | Stripe Connect (Express) account, tax registration, then env | Owner |
| `COACH_PRO_ENABLED` (Free/Pro gates and the Pro upgrade), `COACH_MARKETPLACE_ENABLED` (`/coaches`) | Price (`COACH_PRO_PRICE_USD_CENTS`), payments live, then env | Owner |
| `BOOK_STORE_ENABLED`; ebooks/bundles/downloads (EBOOK policy) | Store terms matching what is sold (EBOOK-1 terms for ebooks), payments, then env | Owner (legal) |
| `SEASON_PASS_PURCHASE` | Payments live, then env | Owner |
| `REAL_MONEY_COMPETITION` | Legal review (owner 2026-10-20: keep off) | Owner |
| `STUDIO_CREATOR_ENABLED` (Studio credits, cartridges, partner keys) | Payments live (`VIRTUAL_PURCHASES_ENABLED`) and a refund rule for credit packs (`docs/LAUNCH-SALES.md` §8.7), then env | Owner |
| Every "Opens soon" product card (`components/shop/opens-soon.tsx`, Pro, packages, 1:1 booking online) | Follows its store's payment switch above | Owner |

### 3.2 Legal, policy, age and consent

| Switch | What turns it on | Who |
|---|---|---|
| `FACE_SCAN_ENABLED` (Closet "Scan My Face") | Biometric consent text and a legal review; this lane never turns it on | Owner |
| `TRY_AGE_BANDS_ENABLED` (`/try` birth-date bands) | An age-rule decision (Cyber B1), then env | Owner |
| `TEEN_POSE_REVIEW_ENABLED`, `TEEN_VBT_SAVE`, `TEEN_E1RM`, `TEEN_READINESS`, `TEEN_SHOT_SAVE` (code constants) | Owner decisions on teen data (guardian consent; `docs/COACH-VIDEO-REVIEW.md`) | Owner |
| `GUARDIAN_WITHDRAW_LIVE` (`lib/consent/guardianGate.ts`) | The guardian withdraw path built, the consent words live, the `*_CONSENT_SINCE` go-live dates set | Owner (consent rule) |
| `ADULT_NUMBER_SYNC_ENABLED` (`lib/session-setup/sync.ts`) | The AB-04 opt-in (`prisma/pending/2026-10-04-adult-optin-ab04.sql`) | Owner (SQL + consent) |
| `CAMERA_TIMES_SAVED` (`lib/sprint/cameraSprint.ts`) | The movement-save opt-in's words cover sprint times (privacy text) | Owner |
| `CLIP_UPLOADS_LIVE` (form-review clips) | Storage bucket, lifecycle rule, consent text, retention, a table (`docs/COACH-VIDEO-REVIEW.md` §5) | Owner |
| `COACH_PARITY_HEALTH_ENABLED` (health questions in check-ins) | Health-data consent text approved | Owner |
| `NEXT_PUBLIC_COMBINE_DRAFT_COPY` | The combine's draft privacy and consent lines approved | Owner |
| `REVIEW_TEXT_PUBLIC` (coach review text on the public page) | The safety lane's shared abuse screen (SAF-06) wired in, and the CoachReview SQL | Safety lane, then owner |
| `STUDIO_SHARE_ENABLED` (Studio share links) | `prisma/pending/2026-10-26-studio-share.sql`; Terms §4 (user content shown to others) and Privacy text; the safety lane's report target; then env | Owner |
| `/teach/motion` (motion lessons, "opens soon") | The owner signs off the look (owner 2026-10-20) | Owner |
| `/play/adventure`, `/play/adventure-br` (unlisted) | The owner lists them (Adventure's open decisions) | Owner |

### 3.3 Accounts, keys and outside services

| Switch | What turns it on | Who |
|---|---|---|
| `ABACUS_ENABLED` (AI Coach chat, the Studio's AI builder, the importer's AI reader `COACH_IMPORT_AI_ENABLED`) | The AI service key (`ABACUSAI_API_KEY`) and its cost, then env | Owner |
| `EMAIL_ENABLED` (all mail) | The owner's Google Workspace mailbox (app password or service account; ops session), then env | Owner |
| `NEXT_PUBLIC_JOIN_LAB_ENABLED` (signed-out email form) | Mail on, then env and a rebuild | Owner |
| `NEXT_PUBLIC_PROGRAM_SIGNUP_ENABLED` | The email waitlist can save safely; the page no longer reads it | Owner |
| `COACH_REVIEW_UPLOADS_ENABLED`, `COACH_VIDEO_UPLOADS_ENABLED`, every `UploadsComingSoon` (soundtrack, creative card, branding, catalogue video) | The storage buckets (OWN-16), then env | Owner |
| `NEXT_PUBLIC_COACH_LIVE_ENABLED` (live coaching calls) | A TURN relay (`PARTY_TURN_URLS`, `PARTY_TURN_SECRET`), then env | Owner |
| `LIVE_RELAY_BUILT`, `BROADCAST_READY` (stream to Twitch / YouTube) | A paid WebRTC → RTMP relay server | Owner |
| `LIVE_STREAM_SCHEDULE_ENABLED` (`/live/schedule`) | The owner's real stream schedule, then env | Owner |
| `NEXT_PUBLIC_NEXUS_ENABLED` (Nexus gateway client) | A Nexus gateway (`NEXUS_GATEWAY_URL`) | Owner |
| `NEXT_PUBLIC_SW_ENABLED` (installable app's service worker) | "The owner turns it on after a device check" (`lib/pwa/sw.ts`); build-time | Owner |

### 3.4 A pending SQL table (the owner's `pending-sql` step, `docs/PENDING-SQL.md`)

Each of these says "coming soon" / "opens soon" until its file is applied; nothing else is missing. `npx tsx
scripts/pending-sql/cli.ts plan`, then `apply`, against production (the owner's step).

| Screen | File |
|---|---|
| Squads and teams (`/squads`) | `2026-10-25-teams-squads.sql` |
| Combine day (`/train/combine`, results) | `2026-10-25-combine-day.sql` |
| Teaching on FEL (`/teach`, the queue, course studio) | `2026-11-03-teacher.sql` |
| Group booking (`/groups`, one-on-one, coach groups) | `2026-11-02-group-booking.sql` (plus the gym config and a coach listing) |
| Coach check-ins, habits, roster calendar, automations, paste a program | `2026-10-26-coach-parity.sql` |
| Signature programs | `2026-10-25-signature-programs.sql` |
| Readiness check-in | `2026-10-25-coach-readiness.sql` |
| Sending sets to your coach (form review) | `2026-10-24-coach-form-review.sql` |
| Library review decisions | `2026-10-25-exercise-library.sql` |
| Adventure server save (`ADVENTURE_CLOUD_SAVE_ENABLED`, the story cloud save, `docs/CLOUD-SAVE-OWNER-STEPS.md`; on `lane/cloud-save`) | `2026-10-07-adventure-save.sql` (already applied, per the schema comment; step 2 there checks) |
| Studio account save (`STUDIO_CLOUD_SAVE_ENABLED`, on `lane/studio-save`) | its own SQL, in the owner's deploy session (owner 2026-10-17 Q8) |

### 3.5 Explicit owner decisions to keep it off

| Switch | Decision |
|---|---|
| `crowd.forgeFront` (forge rivals in the crowd's front row) | Off by the PM on 2026-10-30; "crowd forge front parked by Elijah 9:45 AM Nov 9" (`lane/demo-models-1`, 30dfdae5, which also adds `CROWD_FORGE_FRONT_ENABLED`). |
| `NEXUS_STUDIO_ENABLED` (the editor at `/studio`) | "/studio stays unlinked (flag-gated) until the owner says ship" (2026-10-14). See §5. |
| `COACH_SOLO_DRAFTS_ENABLED` | "OFF, AND NOT WIRED TO ANY SURFACE: an owner call" (`lib/coach/weeklyDraft/solo.ts`). |
| `dunk.slamVariants`, `STRONG_HAND_RETURNS` | §2. |

## 4. Class C: not really off

| Switch | Why it is not "off" |
|---|---|
| `hoops.blockDiceOn`, `hoops.stealDiceOn`, `hoops.aiBlockReactOn` | 0 is the newer rule; 1 restores the old dice for an A/B. |
| `HAS_TIME_WINDOWS` (`lib/courts/CheckIn.ts`) | A deliberate "no": the courts system has no late-night windows, by the mission. |
| `VIDEO_TRAINING_USE` (`lib/capture/privacy.ts`) | A promise, not a setting: video never trains a model. |
| `FEEL_PANEL_ENABLED`, `FEEL_PANEL_USERS` | The owner's dev panel. |
| `NEXT_PUBLIC_JUMP_PILOT_CAPTURE` | The force-plate lab's build only. |
| `NEXT_PUBLIC_PLAYTEST_MODE` | Named in `.env.example`; no code reads it. |
| `NEXT_PUBLIC_SKINNED_BODY`, `NEXT_PUBLIC_PROCEDURAL_ENVIRONMENTS`, `NEXT_PUBLIC_PROCEDURAL_CHARACTERS`, `NEXT_PUBLIC_PREMIUM_DRESSING`, `NEXT_PUBLIC_MOCAP_DUNK`, `NEXT_PUBLIC_DUNK_FINISH_VARIETY`, `NEXT_PUBLIC_FEL_BODY_RIDE` | Already on (the variable is a rollback); body ride is on for kart and plane in `RIDE_DEFAULT_ON`. |
| `CHI_BURST_ENABLED` (Karate) | `true`: on. |
| `?noplant=1`, `?noposture=1`, `?nomotion=1`, `?nolegs=1`, `?norimaim=1`, `?noreach=1` | Development-build A/B flags for the rig. |
| `WALLED` (`lib/babylon/modes/shipStatus.ts`) | The in-development wall is empty: no mode is behind it. |

## 5. Nexus Studio

The owner wants Nexus to be the best editor in the world. Its three switches are production environment variables, so "on" here
means: the code works with the switch on and passes its gates, and the owner gets the exact line to set.

| Switch | What it opens | Why it is off | Class | What turns it on |
|---|---|---|---|---|
| `NEXUS_STUDIO_ENABLED` | The editor at `/studio`, for **founder and admin accounts only** (the role is read from the database on every request; everyone else gets the same 404 as with the switch off, NEX-01) | The owner's decision: "/studio stays unlinked (flag-gated) until the owner says ship" (2026-10-14). Not a quality hold. | B | The owner sets `NEXUS_STUDIO_ENABLED=1` in production. Nothing links to `/studio`, so only an owner or admin who types the address sees it. |
| `STUDIO_SHARE_ENABLED` | Share links (`/play/shared/<token>`) | The `StudioShareLink` table (`prisma/pending/2026-10-26-studio-share.sql`) is not applied; Terms §4 (user content shown to others), the Privacy lines, and the safety lane's report target are not done (`docs/NEXUS-ROADMAP.md` §2.3, §3.5) | B | Apply the SQL, approve the Terms and Privacy text, land the safety lane's report target, then `STUDIO_SHARE_ENABLED=1`. |
| `STUDIO_CREATOR_ENABLED` | The paid surface: Studio credits, cartridges, partner keys | Money: it sells credit packs (`VIRTUAL_PURCHASES_ENABLED` and a refund rule first, `docs/LAUNCH-SALES.md` §8.7) | B | Never by this lane. |

**Measured with the switch's code on (2026-11-10, release `d394b11b`).** The studio-easy rig (`scripts/probes/_studio-easy-probe.mts`:
the real `/studio` page, its eleven creator tasks at a phone 390 × 844 and a desktop 1280 × 800) on today's code: **18 of 22 task
runs done**, with the same tap counts as the studio-easy audit's "after" (`docs/STUDIO-EASY-AUDIT.md` §5): new project 2 taps,
first court 2, place 3 + 1 key, AI builder 4 + 1, character 4, script 2 (5 graph nodes take focus), save 0 (autosave 1.5–1.6 s),
reopen 1, publish 2 (the publish gate passed and downloaded the venue file on both). The four that did not finish were the rig, not
the Studio:

- **Play-test (both widths) and phone first court:** "Invalid URL" — the rig reads the new tab's address before the tab has one.
  The same "Play it" button opened the game in the same run on desktop first court, and that code has not changed since the audit
  measured it working (`components/nexus-studio/studio-app.tsx`, last change `00b6255b`).
- **Phone, the light's colour** (the audit's one open item, "the colour fill timed out on the phone"): measured on its own
  (`scripts/probes/switch-on/studio-colour.mts`): at 390 × 844 the colour field is there, enabled and not covered; it sits about
  170 px below the first screen once Inspect is open, and filling it worked (`#ff3366`) on the phone and the desktop. Not reproduced.
  JPG: `colour-390.jpg` in the lane's scratch folder.

**Re-measured by `lane/studio-22` (2026-11-11, owner: "Fix the last 4 first"): 22 of 22.** The claim above was checked, not
trusted (`docs/STUDIO-EASY-AUDIT.md` §8). Play-test and first court were the rig, as said: reproduced 4 of 4 on `bd030d9d`, and the
rig had never followed the tab into the game at all. The phone colour was **both**: the rig never pressed Inspect (Playwright counted
the colour inside the hidden sheet as visible), and once Inspect is pressed the light's colour sat 192 px below the screen in a
108 px sheet. The rig is fixed and now follows Play-test into the real game page; the Studio's phone Inspect now opens on the
object's own fields (192 px below → on the first screen). Results, the 11 tasks at 390 × 844 and 1280 × 800:

- **Production build (what `NEXUS_STUDIO_ENABLED=1` serves), three runs: 66 of 66, 22 of 22 in each run.** Play-test moves the tab
  to `/play/tennis?variant=tiebreak&share=…`; the game loads the Studio's venue (the one handed over, not competitive), the run
  starts as practice (`playtest: true`), and after "Make it for me" the scene holds the Studio's four floodlights under its night light.
- **Development build (the audit's configuration), one run: 22 of 22.** Play-test opens `/dev/mode/tiebreak?venue=…` in a new tab
  and the game loads the same venue.
- Tap counts held against the audit's §5 in every run; the phone's "place" is now measured at 4 taps + 1 key (Floodlight, Inspect,
  the colour picker, Ctrl+Z), where §5 had it open.

JPGs (studio-22 scratch): the game running from the Studio, `prod/phone-playtest-game-run3.jpg`, `prod/desktop-firstcourt-game-run2.jpg`;
the phone's Inspect before and after, `inspect-390-before.jpg`, `inspect-390-prod.jpg`.

**Recommendation for the owner:** set `NEXUS_STUDIO_ENABLED=1` when you want to use the Studio in production yourself. It opens
the editor to founder and admin accounts only, opens no paid surface and no share links, and is undone by unsetting it.


## 6. Handed over: `anim.inertial` (owned by gameplay-clean since 2026-11-10)

The coordinator moved `anim.inertial` to `lane/gameplay-clean-6` while this lane was measuring it. The work is kept in this branch's
history for that lane to take (`git diff d394b11b fe7b6868 -- FEL-full-app/lib FEL-full-app/docs/FEEL-PANEL.md`), and removed
from the branch's head, so this lane's PR touches none of its files. Rig: `scripts/probes/gameplay-clean/` (one build, the knob set
by `&playtest=1&feel=`), 14 s anim-only runs, two a side where shown, the reset-aware counter; `scripts/probes/switch-on/abtable.mjs`
adds the control that the knob really took (an "on" run shows 0 % of frames mid-crossfade; an "off" run 5–27 %).

**As shipped (AF-1), on is worse:** karate 42.4 → 50.6 hard pops a minute, karate VS 31.8 → 63.5, mixed combat 19.0 → 51.2,
football 4.3 → 25.6, derby 0 → 16.9; showdown, duel, skateboard, 1v1, 3v3 and dunk about the same.

**Three faults, found frame by frame and reproduced headless on the hero, each fixed behind its own knob (0 = AF-1 exactly):**
1. `anim.inertialAllBones`: the 'guard' capture keys 7 bones and not the legs, so AF-1 kept no history for the legs while it played;
   the next clip that keys them (guard → guard step / run) got no offset and the knee jumped 32–62° on the switch frame. The other way
   (run → guard) the legs froze mid-stride, 55° off where a linear fade leaves them. Fix: history for every node any clip keys, and a
   bone the new clip does not key eases onto its bind pose.
2. `anim.inertialMinHalfLifeSec` 0.045 s: the half-life is 0.5 × the fade, 0.02–0.03 s on the fighters' 0.04–0.06 s switches, so two
   thirds of an 80° offset went in one frame (karate VS jab → run, forearms 55–58°). Chosen from 0 / 0.045 / 0.07.
3. `anim.inertialMatchVel`: the offset is a 3-D rotation vector starting at the old motion's velocity minus the new clip's (Holden).

**With the three fixes, hard pops a minute (off → fixed, two runs a side; "default build" = the fixes as defaults, no knob set):**

| Mode | Off (linear) | Fixed, knobs set | Fixed, default build |
|---|---|---|---|
| karate | 42.4 | 14.9 | 16.9 |
| karate VS | 31.8 | 17.0 | 17.0 |
| showdown | 23.3 | 14.9 | 14.9 |
| mixed combat | 19.0 | 16.9 | 12.8 |
| duel (wired by this lane) | 19.1 | 12.7 | 8.5 |
| skateboard | 21.2 | 4.2 | 4.2 |
| football | 4.3 | **17.0** (worse) | – |
| derby | 0 | **17.0** (worse) | – |
| 1v1 (one run) | 21.1 | **34.1** (worse) | – |
| 3v3 (one run) | 59.1 | 59.4 | – |
| dunk (one run) | 80.4 | 80.9 | – |

The recommendation this lane would have shipped (commit `fe7b6868`, never on the head): on by default in the six modes that measured
better (a new knob `anim.inertialModesOn` 1, 0 = linear there exactly), the global switch left at 0. Open for gameplay-clean: why
football and derby get worse, and a hit react → guard frame in showdown (thighs 66° in one frame, once in two runs) that looks like a
hard cut dropping a live offset.
