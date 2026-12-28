# Hand-off: magic-fx

## 2026-12-28, evening: seen in the real game, mended, first film sheets

Sheets, today above new, all from the running Adventure: `docs/handoff/magic-fx-film/` 1 bolts, 2 cones and waves, 3 mind powers and fusion, 4 strikes, guards and foes, 5 phone upright.

**What a player notices**
- With no switch, on a phone: a body slam in the fight modes leaves its crack in the floor again. It has been missing there.
- With `fx.magicOne` and `fx.hitsOne` at 1: a spell can be told by its shape, from the hand to the mark it leaves; the ward and the insight can be seen as long as they last; a cone and a wave show the ground they take;
  finisher, parry, block, broken guard, dodge, knock-out, fusion and revive each have a moment. Before, most of these drew nothing one could see.

**Switches.** All four as they were: `fx.magicOne` 0, `fx.hitsOne` 0, `fx.fightOne` 0, `fx.amount` 1. The crack repair is on, without a switch.

**What the first film found**
1. The new effects were painted UNDER World 1's paving: a wide see-through sheet that sorts after the kit, so spells showed on grass and monsters and nowhere on the court. No headless test could see it. Such floors now go first while
   the kit is up (flat, over 40 m, see-through), and get their place back after. Checked by picture: today's warning circles are NOT affected (the sheet's middle is 180 m away, over the void), so nothing was changed for them.
2. Cones and waves looked like rows of separate things. Each now pushes one joined wall of its element, and the cone's edges and lip are drawn on the ground.
3. Light added to pale stone turned white: ground light is now laid over it in its own colour.
4. The finisher was a white disc: now two crossing cuts. A broken guard threw brown squares: now splinters. A dodge leaves the body's shape behind. A ring closing on the feet shows a cast the body hides from the camera.
5. Pieces near the eye filled the picture: they thin out within 4.6 m. Near a foe winding up each piece is held back by where it stands, not by the middle of the wave. The partner's blows are drawn at 60% so they do not cover your foe.
6. Reduced motion drew a cone or a wave at 75% of the reach that hits. Now the true reach. Looked at on the test floor only: calm, fewer pieces, lightning still.

**The repair.** `combat/combatFx.ts`, `perf.fightPhoneOneFx` (ships 1): the phone's one crack mesh wore a cloned material, and Babylon's `DynamicTexture.clone()` is blank and never ready. So no crack was drawn, and `scene.executeWhenReady`
could not fire after a fight had mounted its effects; `core/phoneSkinMap.ts` starts its texture swap from it. Whether phone skins really stayed on the heavy map in the fight modes was NOT measured. Any other `material.clone()` over a
painted texture has the same trap; the rest of the code was not searched.

**Numbers, worst swarm** (8 foes, 3 casting, your wave going off, phone tier upright, software renderer, same 45 frames, sides in turn; `bench.js`), median ms a frame:

| | today | new |
|---|---|---|
| script and draws, picture shrunk (fire / shadow) | 38.8 / 37.4 | 39.2 / 38.2 |
| the kit's own script | | 0.2 to 0.3 |
| full size, first version (fire) | 262 | 306 (+17%) |
| full size, after thinning for phones (fire / water) | 263 / 268 | 288 / 300 (+10% / +12%) |

Draws 58 to 67 on both sides (row 86), at most 721 shapes a frame, none dropped. **So the bar "never slower than today" is NOT met on this renderer while a wave is up**, about half a second. A software renderer overstates what covering pixels
costs; it needs a look on a real phone. If it is too much there, `fx.amount` or fewer wall pieces on phones is the place to cut. (A build with the tone curve off read +8%, but washed the colours out, so it was taken back.)

**The two failing tests** in `adventure/world/dress.places.test.ts` were only missing models: 3 of 3 pass here, with nothing changed.

**Tests.** New: `combatFx.crackPhone.test.ts` (red without the repair, green with it) and four in `magicFx.test.ts` (27). None relaxed. On this machine: `tsc --noEmit` clean; vitest over adventure, combat, visual, feel-panel and fel-quality-phase1 2129 passed, 4 skipped, 0 failed (before the last small commit, whose own file then ran 27 of 27). CI was wholly green
on the head this session started from (`9edd43b9`); for the new commits read it on the branch, it had not finished when this was written.

**Numbers to flag** (all behind the knobs): others' blows 60%; pieces thin within 4.6 m of the eye; see-through floors over 40 m go first; knock-out gold `#ffe08a` to `#ffcf4a`. `assumption:` all by eye.

**Not checked:** a real phone; landscape; the true desktop tier in the game (the film runs on the phone tier; the desktop tier was seen on the test floor); the fight modes themselves with `fx.fightOne` (seen on the test floor only, there the
hits are clearer and the blade's cut was thin from the side, since given an edge line); reduced motion in the game; the other worlds.

**Waiting:** `lane/fight-moves` has not landed in `lane/finish-release`, so `castLook` is still the stand-in. Its `SPELL_POSE` was read: same hands, but for the insight (both hands there, the right one here).

**For the rig's owner:** the hero's bone `RightHand` is drawn on the LEFT of the screen when seen from behind (facing +z it stands at x -0.24, in a left-handed scene). Effects follow the bone, so they are in the right place on the body; the body
itself looks mirrored. Not touched.

**Still weak to my eye:** the wind bolt in flight (thin against pale stone); a dodge's afterimage is faint; a bolt's charge is mostly hidden by the body, so the ring at the feet carries it until the cast clips land.

**Next:** join the cast table; film karate, Showdown, the Duel and Mixed Combat; other worlds; landscape; reduced motion in the game; cut the wave's cost.

**Question for the owner:** after the sheets, may `fx.magicOne` and `fx.hitsOne` be turned on? Recommended: yes on computers now, on phones after a try on a real one.

---

# The first hand-off (2026-12-28, before anything had been seen)

Branch `lane/magic-fx`, port 4004, from `origin/lane/finish-release` at `40b994c0b`. The subject, in the owner's words: "Do a magic pass/ special effects pass".
Goal: magic and hits that look better than the best action games, original, readable and fast on a phone. All of it stays behind knobs at 0 until the owner has seen the film.

**The new effects have never been seen in a browser yet.** They pass headless tests; their look is unjudged. Seeing them is the first thing to do.

## What is there today, worst first

From 100-odd pictures of today's real Adventure (World 1 arena, 960 x 540, which runs on the phone tier), beside the live particle counts. The phone view was not taken. The pictures stayed on the old
machine; `film.mts` makes them again.

| # | effect | what is drawn today | what is wrong |
|---|---|---|---|
| 1 | Ward (barrier), Insight (foresight) | 16 specks for a moment, then nothing | up to 6 s and 5 s of protection that cannot be seen at all |
| 2 | Fusion, revive | nothing (0 particles) | the biggest moment with a partner is silent to the eye. A level gained was not photographed |
| 3 | Strike of your own, dodge, monster's blow | nothing in the air for the strike or the slip; a blow has the red circle and then a few specks | no arc, no trail, no afterimage |
| 4 | Partner's cone and wave | the cone: 60 specks, not to be seen at the play camera; no area shown. The wave: NOT seen, my rig's cast was refused (see traps) | you cannot tell where it reached |
| 5 | All eight bolts | the same 0.5 m ball in eight colours, about 10 pixels wide; 16 specks at the cast, 20 more at the hit | no charge, no hand, no trail, no landing, no mark. Only colour tells them apart |
| 6 | Hit, heavy, finisher, launch, block | the same few specks (18 to 52 live) | start in the MIDDLE of the body, so a big monster swallows them; a finisher looks like a jab |
| 7 | Broken guard, knock-out | dust, not visible in the picture | no moment |
| 8 | Parry | a few white specks | the best defence reads like nothing |
| 9 | Caster's shot | a plain yellow ball | looks like the player's own lightning |
| 10 | Stillness | a green-blue tint over the screen | no place, no clock |
| 11 | Lift | one thin lavender hoop | works, thin; nothing ties it to the hand |
| 12 | Fight modes: blade and staff streaks, hit stars | thin streak 0.1 to 0.15 m, star and sparks | from the code only, not photographed. Aura and supers are the best of the lot |

Also found: the charge makes no sound (`adventure/audio/storySfx.ts` plays only at the release; not this lane's file). Dunk Contest and hoops effects are out of this round and were not looked at;
the task still asks for a list of what looks weak there.

## Done

- `lib/babylon/visual/magicFx/`: `switches` (knobs), `atlas` (34 shapes painted by code on one sheet, nothing under `public/`), `batch` (the pen: two draws in all, one blended, one added), `kit` (one a scene, pools,
  clock, reduced motion, holds back to 55% within 3 m of a foe winding up), `palette`, `elements` (each element: head, tail, shed, sprout, splash, mark; cone = rows of sprouts, wave = rings of them), `mind`,
  `strikes`, `hands` (bones through `boneNode`), `spellView`, `fightView`, `fightHits` (fight modes), `magicFx.test.ts`.
- `lib/babylon/adventure/magic/castLook.ts`: stand-in table, spell -> clip, release second, bone.
- Wired by short edits in `adventure/magic/view.ts`, `adventure/combat/view.ts` (shared file), `combat/combatFx.ts` (hit only), `combat/weaponTrail.ts`.
- Knobs, group "Magic · effects": `fx.magicOne` 0, `fx.hitsOne` 0, `fx.fightOne` 0, `fx.amount` 1. Rows, test, `docs/FEEL-PANEL.md`, `docs/LANES.md`.
- At 0 nothing is built and today's sparks and balls are drawn (tested).

Headless numbers, phone tier, eight foes with some casting and a wave going off, most quads in one frame: fire 174, water 228, earth 254, wind 282, ice 282, light 174, shadow 633, lightning 749; room is 704 body +
416 glow and none is dropped. This is NOT a speed measurement. Today's draws in the pictures: 55 to 101 a frame (story row allows 86), 0 to 60 particles.

Tests: `magicFx.test.ts` 23 of 23. Wider local run on an earlier state (adventure, combat, feel-panel, fel-quality-phase1, magicFx): 1446 passed, 4 skipped, 3 failed: two in `adventure/world/dress.places.test.ts`,
which I put down to the light checkout having no models (assumption, not checked against GitHub), and one of mine, the shadow wave over its room, since fixed. No test was relaxed.

## Half done

- `scripts/probes/magic-fx/sheet.mts` and `sheet-entry.ts` build, but have never run in a browser: the job waited in the queue and was cancelled for this hand-off. Their `fight` set (today beside new) is the newest part.
- `film.mts` ran once, today's side only, desktop only, and hit its 15 minute cap (about 20 s an act).
- Fight modes: only the hit and the weapon sheet use the kit; slam, puff, aura and blink are as before.

## Next, in order

1. Read CI for this branch's head and mend what it says. The first push failed type-check (four errors, mended in the next two commits); type-check and lint then passed at `33722c09c`, its unit tests, suites and build were still running, and no whole green run has been seen.
2. Run `sheet.mts`, all sets, desktop and `TIER=mobile`, day and `NIGHT=1`. Look hard, rework the weak shapes. Doubts to check first: is every shape big enough at the play camera (about 8 m away), do light and wind read on pale sand,
   does the ward hide the hero, does crimson on a struck hero look like blood (kid-safe: it must not).
3. Merge `lane/fight-moves` when it lands on finish-release (it is pushed, head `294f00973`): `adventure/combat/fightLook.ts` has `SPELL_POSE` by spell SHAPE (`clip`, `clipSec`, `releaseSec`, `hand: 'RightHand' | 'both'`)
   and `STRIKE_READS` (which limb, contact second). Make `castLook` read it and drop the stand-in. Its `releaseSec` is on the CLIP's clock, already stretched to meet the sim's castSec, so keep the charge on `castingOf().t01`; mine is on
   the sim's clock. Let `STRIKE_READS` name the limb instead of the speed test in `fightView.swing`. Its hand for the ward and stillness is 'both', like mine; nothing else should change.
4. Merge `lane/land-waves` when it lands: it edits both `view.ts` files, `magic/{cast,index}.ts` and `combat/{index,damage,fightState}.ts`.
5. Film the game: every act, today beside new, `VIEWS=desktop,portrait`, split over several runs with `ACTS=`. For a true desktop tier use a view with a short edge above 540 (720 was the plan); 960 x 540 counts as a phone.
6. Measure the worst swarm moment on the phone tier, today and new: draws, meshes, frame milliseconds (act `swarm`; take the time without the software renderer's noise in mind). Never slower than today; budget rows are never raised.
7. Film karate, Showdown, the Duel and Mixed Combat with `fx.fightOne`; run their budget tests.
8. Reduced motion film. Distortion was left out: the task allows it on computers only, and none is built.
9. Hand in: the ranked list with pictures, then sheets spell by spell, today beside new, phone and computer.

## Decisions the coordinator gave

- The hero's body clips are fight-moves' work: build the effects against its table, do not add clips here.
- All look changes behind one knob group at 0 until the owner has seen the film. Repairs ship on, with a test that fails without them.
- Say which existing switch to turn on instead of writing a second version. My view, before any film: `combat.koBurst` and `combat.react` only add more of the same sparks, so `fx.hitsOne` would replace them; `combat.feel` (tell shapes, hit-stop) stands beside it.
- The monsters' ground circles belong to monster-bar; AdventureMode and the cast rules to open-fire; lock files to lock-swarm; strings, dash and defence to fight-moves; the clip registry to anim-wiring. Hoops and the Dunk are out. Physics Arena stays frozen.
- No other commercial game named anywhere, no blood, no fast full-screen flashing. Only `lane/magic-fx` is pushed: no PR, no `main`, no deploy, no dependency, no schema.
- Pictures go in one job; wide tests, tsc and builds run on GitHub.

## Guesses and numbers to flag (all behind knobs at 0)

`assumption:` a hand or foot over 4.5 m/s leaves its own streak, slower draws the strike's arc. Bolt drawn 0.66 m across (today 0.5; the sim's reach is unchanged). The picture joins the sim's line 0.12 s after the hand. Held back to 55% within 3 m of a wind-up.
New camera shakes on your own spells: bolt 0.05, throw 0.05, cone 0.05, wave 0.08; JuiceKit silences them for reduced motion.

## Running the probes

    node scripts/probes/magic-fx/build.mjs <site>             # story.js = the real Adventure, sheet.js = the kit on a plain floor; add "sheet" or "story" for one
    SITE=<site> OUT=<dir> SETS=bolts,surge,wave,mind,hits,swings,foes,fight TIER=desktop NIGHT=0 npx tsx scripts/probes/magic-fx/sheet.mts
    scripts/probes/magic-fx/sheets.sh <site> <dir> [mobile] [1 = night]          # every sheet, 20 s
    scripts/probes/magic-fx/films.sh <site> <dir> <view> <acts> <acts> <acts>     # the game, three processes; about 13 s an act and side
    node scripts/probes/magic-fx/contact.mjs <dir> <out.jpg> <view> <acts>        # today above new, under 400 KB
    PRE="$(cat scripts/probes/magic-fx/bench.js)" VIEWS=portrait ACTS=none SITE=<site> OUT=<dir> npx tsx scripts/probes/magic-fx/film.mts   # the swarm, run it alone
    SITE=<site> OUT=<dir> SIDES='today={};new={"fx.magicOne":1,"fx.hitsOne":1}' VIEWS=desktop,portrait ACTS=bolt-*,ward npx tsx scripts/probes/magic-fx/film.mts

Each starts its own server on 4004. `film.mts` needs `public/models`, `textures` and `audio`; `SERVE=<another checkout's serve.mjs>` serves them from there. `ALL=0` takes two elements for the cone and wave instead of eight.

## Traps

- In the first film the partner's second cone and both waves never cast (no `spell:cast`): most likely the cooldown left from the act before. The stage now clears cooldowns through `magic.adopt`; that mend has not been run. Do not read "nothing drawn" there as today's look.
- A test or a page must call `setFeelUser(true)` AND `setFeelSession(null)` before `setFeelOverride`, or the knob stays at its default without a word.
- A submesh with a shortened `indexCount` needs its own bounding info, or Babylon's sort throws.
- The light rig makes every new mesh a shadow caster unless its name starts with `__`, and the glow layer picks fixtures by name: the kit's meshes are `__fxkit_body` and `__fxkit_add`. Keep the word glow out of them.
- A light added on top shows nothing on bright sand: put the shape in `BODY`, only the heart in `GLOW`.
- `k.pts` is one borrowed array: finish a ribbon before the next painter fills it.
- Only `view.ts` may import Babylon inside `adventure/magic` and `adventure/combat` (a test holds it).
- The kit lives as long as its last painter; a mode without a view must hold one (`FightHits`).

## Open questions

None for the owner until there is a film.
