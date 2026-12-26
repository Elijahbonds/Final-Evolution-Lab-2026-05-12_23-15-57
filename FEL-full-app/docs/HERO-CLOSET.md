# The finished player and the Closet (lane/hero-closet, 2026-12-24)

Owner, 2026-12-24: the finished character is the body he wants on the player, and the goal is **one character, the same one, everywhere a player sees
themself**: the modes, the builder, the profile, the workouts. This page says what of a player's own look that body can show, who gets it, where, and
what is still needed. The knob is **`art.heroOne`**. It ships **0**; the last commit of `lane/swap-in` makes it 2 (owner,
2026-12-25: "Let's swap the good models in instead too", "All new bodies everywhere, no more weak models"). At **0** every old body stands, and nothing new loads:

| value | what happens |
|---|---|
| 0 | the old bodies, everywhere |
| 1 | the preview hero-one shipped: in 1v1 every player gets the finished body as it was made, whatever they chose |
| **2** | **the finished body, in every place checked with it (section 6; the four hoops modes, Dunk Duel, the profile, the Closet, the Creator and the workouts), where every part of the player's look shows on it; everybody else keeps today's body, unchanged** |
| 3 | the same, and also in the places still being checked: for judging, not for players |

**One answer, asked by every door.** `lib/babylon/core/playerBody.ts` `bodyFor` takes the look and the place and says which body stands there. The modes,
the profile, the Closet, the Creator, the workouts, the motion lessons, the venue Studio's cast and the early download all ask it, and
`playerBody.test.ts` fails if one of them picks a body another way. Who can wear the finished body is one pure function under it, `heroOneWho.ts`. It is
asked before the body's file is fetched, so nothing swaps while a match runs, and it writes its reason to the console (`[FEL-HERO] today's body: shoes:
shoes_evo`). Nothing a player owns, saved or paid for is read differently, written or priced: only which body stands there.

## 1. Everything a player can set or own

**Since 2026-12-25 every row below that says "today's body" is shown on the finished pair** (`lane/builder-bar`; the list is at the end of `docs/BUILDER-BAR.md`), but
for the owner's scan. The rows are kept for how each was judged first.

"As made" = already so in the file. "Shown" = done here, at spawn. "Today's body" = the rule leaves that player on the body of today.

| What | Who sets it, where | Choices | On the finished body | How, and how big |
|---|---|---|---|---|
| **Skin tone** | Closet | 12 swatches, or any hex | **Shown**, all 12 and any other human tone. A blue or a green one: today's body | the body's own skin map with the player's tone in place of its mean; pores, palms, lips and cheeks keep their own hue and shade. The palest swatches keep a pale skin's warmth, the deepest a floor and more contrast, so neither end loses the face. No new map, no extra draw |
| **Hair colour** | Closet | 10, or any hex | **Shown** | the same, on the modelled hair (on a phone by its place on the sheet). Brows and the shaved sides stay dark: they are painted into the face |
| **Hair style** | Closet | 35 | **Shown**: Fade (its own cut), Afro, Box Braids, Locs, Cornrows, Twists, Durag, Buzz, Cropped, Waves, High-Top Fade, Taper, Drop Fade, Mohawk, Frohawk, Spiky, Swept, Mullet. The other 17: today's body | the Closet's own code-built hair, fitted to this head. The body's modelled hair stands for "Fade", the style every account starts with. Bald waits because his stubble is painted into the scalp; long and tied styles and wraps wait for section 3's reason |
| **Hair extras** | Creator | a second colour; beads, cuffs, bands | The second colour: **shown**. The rest: today's body | the same code; the small pieces were not judged |
| **Beard** | Creator | 7 | Today's body | the code-built beard was tried on him and rejected: its edge breaks up on this jaw |
| **Eye colour** | Closet | 7, or any hex | **Shown** | the iris only, streaks and pupil kept |
| **Face shape, eye shape, brows, mouth, nose** | Closet | 5 to 7 each | **Shown** (lane/swap-in) | both files carry 26 face shapes under the kit body's names; they go on before the hair is fitted. An option with no shape on today's body has none here either, so nothing is lost |
| **Face sliders** (the 7 baked ones, plus sculpting) | Closet, Creator | 0 to 1 | **Shown** (lane/swap-in) | the same shapes |
| **Body: man / woman / the owner's scan** | Athlete Creator | 3 | Man and woman, each their own finished body | the scan keeps today's |
| **Height and build** | Athlete Creator | 90 to 110 % | 100 % only | 1v1 draws everybody at one size on purpose, so this keeps today's body for a player who chose a frame, rather than guess |
| **Sculpted body, girth** | Creator | | Today's body | needs the shape morphs the kit body has |
| **Jersey, shorts, shoes: colours** | Athlete Creator, Creator, or the item's own | any hex | **Shown** | the three painted colours of the kit (cloth, panels and lettering, trim) are split in the shader and the player's go in: jersey, shorts and shoes each their own, the trim in the accent. Folds and stitching stay. A colour nobody picked stays as made, so a new skin tone or hair style leaves the clothes alone |
| **Number and name** | Closet | 0 to 99, 12 letters | **Shown** | drawn once into one 512 x 384 mask where the painted number sits, front and back; the name goes over the back number. The chest keeps its lettering |
| **Free starters**: Lab Compression Tee, Court Shorts, Flight Trainers | every account | | Stood for by the modelled kit, in any colour the player picked | `assumption:` they are what an account is born in, not something a player picked or paid for |
| **Bought and earned garments** (Bonds, Diamond Club and Gridiron jerseys, Glitch Shorts, Evolution Low-Tops, everything from the season pass) | Closet | | **Today's body** | each is its own modelled garment. A finished version of an item can be added to the file one at a time (section 5) |
| **Headband, chain, sleeve, wristbands** | Closet | | Today's body | tried on him and rejected: the headband stands off his brow, the sleeve cuts into his arm, the chain goes under his collar. Small: measure them on this body's own surface |
| **Lab Visor** | Closet | | Today's body | a Creator part; it hangs on the same joint, but was not judged on this head |
| **Creator work**: parts, body paint, marks, Creator clothes, full suit, hidden parts, special eyes | Creator | | Today's body | paint and parts are placed on the kit body's own skin chart; this body has another one. Big: a second chart, or a projection |
| **Equipped card** | Closet | | As before | it colours the ring under the player, not the body |

**What a brand-new player has.** A guest has nothing saved: the default face and colours, and in 1v1 the sport's own kit. A new signed-in
account is given the default face (medium brown skin, "Fade", black hair, brown eyes) and the three free starters. Neither chose any of it, so
the clothes stay **as made** until a colour is picked. A guest's skin is as made too; an account wears the tone its Closet shows as picked, so the
builder, the profile and the match show the same man.

## 2. Who gets which body at 2, in every place that shows it

| player | body | why |
|---|---|---|
| a guest | finished, as made | nothing saved |
| an account that never changed anything | finished: its default skin tone, the clothes as made | it wears what it was born in. An equipped card's colour is the ring's, not the look's |
| a man or a woman who chose anything the Closet or the Creator offers, or wears something bought or earned | finished, in all of it | every part shows (lane/builder-bar) |
| the owner's scan | today's | his rebuilt character waits for his yes |
| a look that could not be read (the network failed) | today's | the default would be a guess, and a guess could hide something |
| a device drawing through WebGPU, with a look of its own | today's | the recolouring is written for WebGL, which the game uses |

If the body's file will not load, or his look will not go on, the player gets today's body before the first frame.

## 3. Women, and anyone who never said

A player who chose the woman's body gets the finished woman (lane/swap-in, 2026-12-25), by the same rule and in the same places. She was made with braids.
Every account is born with the style "Fade" saved on it, so `assumption:` on a woman's account "Fade" means nobody picked a hair style, and she keeps her
braids. A woman who wants the cut has "Taper", "Drop Fade" and "High-Top Fade". Any other of the 18 styles is built for her head as it is for his.

An account that never chose a body reads as a man everywhere in the game, so a woman may have picked only her hair. `assumption:` long and tied styles,
puffs, knots, buns, the hijab and the headwrap were read as "maybe a woman" and kept today's body. Since every style is made for both heads (lane/builder-bar) such
an account gets the finished man in that hair, as it had today's man in it; choosing the woman's body gives the finished woman.

## 4. How the look goes on

- `heroOnePaint.ts`, one material plugin on the body's own materials. **No extra draw, no extra body map, and nothing read back from the GPU.**
  The one new texture is the number and name (512 x 384), only for a player with a look of their own.
- `heroOneDress.ts` finds everything by material and part **name**. What it needs to know about a file's maps is a small record; hero-one's is in the
  code, and a file can carry its own (section 5). A body nobody dressed never gets the plugin.
- Hair is the Closet's own (`lib/babylon/creator/hair`), fitted to a hidden rest copy of the body's parts that is thrown away at once.
- **Numbers set by eye** (`heroOnePaint.ts`): `SKIN_CONTRAST` 1.35 deepest to 0.32 palest; `PALE_WARM` over the palest swatches; `DEEP_FROM` and
  `DEEP_KEEP`, how dark a skin may get; `SKIN_HUE`, how much of a real skin's hue the orange-brown
  swatches take (0.35); `INK_OVER`, the cloth lightness where lettering turns from dark to light; `DEEP_CLOTH`, below which a deep colour is lifted so navy stays
  navy; `trimOn`, an accent the same as the lettering goes half way to the cloth. All were judged with the bodies' form light
  at the 0.6 the owner approved.

- **Colours** (lane/swap-in): the picked colour is the cloth and the picked accent the lettering and piping; the dark side panels stay dark. An accent too close
  to the cloth to be read gives way to white or black (`TRIM_READS` 1.9, by eye). The shoes are coloured by their own pick, else by the shirt's. On clothes
  nobody recoloured, a player's number is in the colour the kit's own number was painted in.

## 5. What a better body file must bring (for cast-one)

Same names and it drops in with no code change:

1. **Material names**: `skin` / `skin.face`, `eyes`, `hair.<cut>` (and `hair.brows` for lashes and brows), `jersey.*`, `shorts.*`, `shoes.*`.
2. **`extras.felDress` on each material** (glTF material extras): `skin` and `hair` = the map's mean colour, linear, bare skin only; `iris` = the iris's colour;
   for cloth `keys: {main, panel, trim}` (the three painted colours, linear), `zones: [{part, rect}]` where one sheet holds several garments, and
   `print: {front, back, name}`, the rects of the painted number and the word over the back's. Types: `HeroSheet` in `heroOnePaint.ts`.
3. **Cloth painted in three colours**: two near grey ones far apart in brightness and one saturated trim.
4. **No number or word pressed into the normal map.** hero-one's 5 leaves a faint raised outline under a player's own number.
5. **The phone's hair as its own part**, or at least its own rectangle on the sheet with no triangle shared (hero-one's is fine).
6. **A lighter painted beard and scalp**, or a second skin map without them: that opens Bald, and cleaner pale faces.
7. (Done.) **Face shapes** with the kit body's morph names (`faceLong` ... `browRaise`, and the preset shapes), on both files: that opens the largest group left out.
8. (Done.) **A finished woman**. Next: other builds and heights. `HeroCan` in `heroOneWho.ts` says what one body can show; each body has its record.
9. **Finished versions of the store's garments**, one outfit at a time. Each is one more id in `HeroCan.outfit`.

## 6. Every place a player sees themself

"Checked" = value 2 shows the finished body there. "Being checked" = the door asks the rule and value 3 shows it, but it has not been judged and measured.
"Today's body" = it does not fit yet, at any value. The table in code is `HERO_PLACES` in `playerBody.ts`; a mode missing from it fails the test.

| place | today | what it needs |
|---|---|---|
| **1v1** | **checked** | |
| **Profile (PRQ page)** | **checked** | nothing. The kept picture is taken again the day the body changes |
| **Closet (the Studio)** | **checked** | nothing for the look. An edit the finished body cannot show (a bought item, a face shape, paint, a part) brings today's body in wearing everything as it was, and undoing it brings the finished one back; the body that stands stays until the next is ready. **The Paint and Parts tools always stand on today's body**: a tap, a sticker and a part are placed on that body's own skin. A photo taken while one of them is open shows that body too |
| **Creator** | **checked** | nothing; the same swap. On a phone it loads the finished body's phone file (2.2 MB; today's body there is the computer's, 3 MB) |
| **Workouts, the exercise library, drills** | **checked** | nothing. **The Muscles tab stands on today's body**, coloured, as before: the finished body has no skin under its clothes. It is fetched when the tab is first opened. One body for both needs a bare finished one. Hands meet the pull-up and dip bars exactly where today's do: neither body closes its fingers on them |
| **Motion lessons** | being checked | hands and feet against the recording |
| **3v3, 3-Point, Dunk, Dunk Duel** | **checked** (`lane/swap-in`) | section 8 |
| Carnival | being checked | the phone rows with it in them |
| Venice hub, the Coast, the city, the Sanctuary | being checked | the phone rows |
| Adventure, Adventure BR | being checked | the phone rows; what he carries sits on today's measurements |
| Karate (both), Showdown, Duel, Mixed Combat | today's body | their own outfit on this body: a basketball kit is wrong there |
| Football, soccer, baseball, derby, tennis, volleyball, golf, tiebreak, sprint | today's body | their own outfit |
| Skateboarding, surfing, snowboarding, big air, free run, dance | today's body | their own outfit |
| Aero Aces, Velocity Kart | today's body | a seat, a harness and a wheel fitted to this body |
| Physics Arena (five) | today's body | nothing: it stays as it is |
| Who Scene It, Brain Brawl | no player body in it | |

The venue Studio's cast shows the body its mode would. `components/coach/exercise-avatar-canvas.tsx` (the old `elijah.glb`) is dead: only
`exercise-demo.tsx` imports it, and nothing imports that but tests that forbid it. Both files are left where they are.

## 7. Numbers in 1v1, today to new

The same frozen moment, light 0.6. The probe's own page, not the phone rows' method.

| | phone: draws in the frame | phone: the player's triangles | computer: draws | computer: the player's triangles |
|---|---|---|---|---|
| guest | 51 to 41 | 52,475 to 52,557 | 534 to 545 | 55,973 to 84,366 |
| red kit, deep skin | 57 to 41 | 51,611 to 52,557 | 554 to 545 | 55,109 to 84,366 |
| navy kit, pale skin, "Swept" | 57 to 43 | 51,875 to 49,757 | 596 to 536 | 55,493 to 77,678 |
| white and green, cornrows | 59 to 45 | 51,703 to 49,583 | 562 to 554 | 53,321 to 75,518 |
| bought shoes | 52 to 52 | 51,619 to 51,619 | | |

The body's file: 2.24 MB to 2.17 MB on a phone, 3.07 MB to 5.72 MB on a computer.

## 8. Where this code reads joint names or weights (for the skeleton lane, rig-bar)

When a finished body gets extra arm and hand joints, code that reads its weights should go through `limbNames` / `foldWeights`
(`lib/babylon/anim/rigNames.ts`, theirs, not in yet). Nothing is changed here now. Every such place:

| place | what it reads | what the extra joints would do |
|---|---|---|
| `lib/babylon/core/heroOneDress.ts` `fitMesh` | **the only place of this lane that reads weights**: it copies `matricesIndices` and `matricesWeights` of the finished body's skin and worn parts, by joint index, into one rest mesh for the hair to be fitted to | fold here, before the copy. It takes four joints a vertex: a file with more (`matricesIndicesExtra`) would lose the rest |
| `lib/babylon/creator/hair/headField.ts` (shared; reached through `syncHair` in `dressHeroOne`) | that mesh's joints by name: Head, Neck, Spine2, and the paint chart's joint classes | the head and neck keep their names; the shoulders' edge is read off the joint classes |
| `lib/babylon/creator/hair/renderHair.ts` (shared; same way in) | finds Head and Neck by `findBone` / `boneNode`; writes hair weights on the body's skeleton | nothing for the arms |
| `lib/babylon/creator/studio/bodyPick.ts` (shared; the Closet's taps, `components/closet/avatar-preview.tsx`) | the weights under a tap, by joint name | an unknown arm or hand joint would name no body part. Paint and Parts stand on today's body, but a tap in the other tabs can land on the finished one |
| `lib/babylon/creator/paint/bodyChart.ts`, `lib/babylon/creator/paint/surfaceMap.ts` (shared) | the joint name to body part table, and `restSkin`, which the three above read through | the table needs the new names, or the fold in `restSkin` serves all of them at once |
| `components/library/exercise-stage.tsx` (the Muscles tab, `anatomyLook.ts`) | weights through `restSkin`, on today's body only | matters only if today's body changes too |
| `scripts/probes/hero-closet/shots.mts` | poses every body by joint name, and aims its cameras at Head | a joint missing from the frozen pose keeps its rest pose |

`playerBody.ts`, `heroOneWho.ts`, `heroOnePaint.ts`, `heroOne.ts` and `heroOneSwitch.ts` read no joint and no weight.

## 9. The hoops modes, today to new (`lane/swap-in`, 2026-12-25)

**No clip tears.** Every clip each mode may play, on today's two bodies and the finished pair, computer and phone files (`scripts/probes/swap-in/tear.mts`): the
longest an edge of the body or its clothes grows past its rest length, scaled to the body.

| clips of | today's man | today's woman | him, computer / phone | her, computer / phone |
|---|---|---|---|---|
| 1v1, 3v3 (184), Dunk, Dunk Duel (72) | 27.8 cm | 41.8 cm | 14.7 / 17.1 cm | 13.8 / 17.8 cm |
| 3-Point (131) | 16.7 cm | 26.2 cm | 9.4 / 9.8 cm | 9.2 / 10.1 cm |

All of them are the shorts between spread legs.

**Who keeps today's body.** Of the 212 choices the Closet offers (106 for a man, the same for a woman), taken one at a time, **all 212 show on the finished pair**
(`scripts/probes/swap-in/covered.mts` asks the rule and lists them; 160 before `lane/builder-bar` came in). Creator work, beards, a height and build of their own and
everything bought or earned show too. Left on today's body: the owner's account (his rebuilt character waits for his yes), a look that could not be read (a guess could
hide something), and a device that cannot recolour the body.

**Hair.** All 35 styles and the beards are `lane/builder-bar`'s, made for these two heads (`docs/BUILDER-BAR.md`). Under his own cut the hair painted on the scalp was
recoloured as skin and read as a brown patch with a hard edge. It now takes the modelled hair's colour and fades into skin along its own edge, from the ear down to the nape
(`PAINTED_HAIR`, `HAIR_EDGE`, `HAIR_FADE`, `SCALP_SHADE` 0.35 in `heroOnePaint.ts`; `assumption:` the amounts, by eye), for a guest too. It stays dark under a dyed top.

Her own braids were a flat slate grey in the Dunk on a computer. Her body files list the braids' triangles in the reverse order against their surface directions (97 % of
them, 100 % in the phone's file; `scripts/probes/swap-in/winding.mts` lists every part), so the shader, which draws them from both sides, turned the directions inward and the
two rim lights gave their full amount everywhere. `faceOutward` (`core/heroOne.ts`) turns such a part when a finished body loads. On one frozen frame the braids went from
(101, 111, 102) to (32, 22, 16). It does nothing once the files list them right, which is the body files' lane to do.

**The phone.** The same six seconds of play on the phone profile (4x slower processor, both ways up; `scripts/probes/swap-in/hold.sh`), today beside him and her. The play is the same every
time, so a frame counts at its fastest over the runs, which takes out what else this machine was doing:

| mode (way up) | runs each | half the frames under, today / him / her | the slowest 5 % over | textures, MB | row | draws at worst | row |
|---|---|---|---|---|---|---|---|
| 1v1 (upright) | 5 | 41.8 / 40.3 / 39.9 ms | 58.7 / 56.3 / 57.9 ms | 135 / 112 / 112 | 156 | 86 / 75 / 73 | 126 |
| 1v1 (sideways) | 1 | 75.9 / 69.4 / 71.0 ms | 133.3 / 141.3 / 134.7 ms | 135 / 112 / 112 | 156 | 98 / 85 / 85 | 126 |
| 3v3 (upright) | 5 | 73.9 / 70.2 / 72.9 ms | 104.9 / 96.4 / 103.5 ms | 171 / 148 / 148 | 174 | 185 / 177 / 177 | 208 |
| 3v3 (sideways) | 3 | 78.4 / 76.1 / 74.4 ms | 109.1 / 105.7 / 105.4 ms | 171 / 148 / 148 | 174 | 187 / 174 / 174 | 208 |
| 3-Point (upright) | 5 | 55.1 / 50.0 / 49.9 ms | 77.7 / 73.9 / 72.7 ms | 164 / 140 / 140 | 173 | 149 / 136 / 136 | 264 |
| 3-Point (sideways) | 1 | 84.7 / 80.2 / 81.4 ms | 150.9 / 156.3 / 153.3 ms | 164 / 140 / 140 | 173 | 239 / 226 / 226 | 264 |
| Dunk (upright) | 3 | 45.6 / 41.2 / 39.1 ms | 62.9 / 58.0 / 55.9 ms | 203 / 191 / 191 | 220 | 82 / 69 / 69 | 155 |
| Dunk (sideways) | 1 | 74.8 / 68.3 / 69.0 ms | 163.5 / 157.7 / 173.7 ms | 203 / 191 / 191 | 220 | 132 / 119 / 119 | 155 |
| Dunk Duel (upright) | 3 | 39.3 / 36.4 / 35.7 ms | 54.3 / 50.5 / 52.4 ms | 194 / 171 / 171 | 219 | 108 / 88 / 88 | 172 |
| Dunk Duel (sideways) | 1 | 66.0 / 61.4 / 60.0 ms | 111.0 / 105.5 / 102.5 ms | 194 / 171 / 171 | 219 | 142 / 129 / 129 | 172 |

The milliseconds are this test machine's, not a phone's: they compare the columns with each other. What is not in the table yet is being measured.

Two stalls in the middle of play are gone. The new face built a shader each time a blink or a shout changed how many shapes it moved (`steadyShapes`: one shader, sized for all
of them, before play). And the court's first shoe scuff built its shader when it landed, on today's bodies too (`WARM_SCUFFS` in `visual/GroundDecals.ts`: built as the mode opens).

The row is the mode's limit in `lib/babylon/config/mobileBudget.json`; no row was raised. `scripts/hoops-phone-budget-tests.ts` now holds 1v1, 3v3, 3-Point and
the Dunk with either finished body.

**The computer.** Picture memory with one new player in the scene (the ceiling is 512 MB):

| mode | today | him | her |
|---|---|---|---|
| 1v1 | 294 MB | 448 MB | 416 MB |
| Dunk | 313 MB | 510 MB | not measured |

Those are the numbers before the maps were cut down. What held the extra 200 MB: one copy each of 17 plain maps, nothing doubled. Eleven of his are 2048 (21.3 MB
each): face, bare skin, uniform, three maps each, plus the hair's two and nothing else; the body they replace has one. An opponent is 10 MB, so there was nothing to
win there. `art.heroMaps` (1, `lib/babylon/scene/heroMapCap.ts`) lets the hair, the three shine maps and the bare skin's one even colour go up at 1024 and the
shoes' shine, the eyes and the teeth at 512: about 153 MB for him and 143 MB for her. The face, the uniform and every relief stay whole. A player with another
haircut wears a second face without the painted stubble, so in a match the made face and hair they never show go up small: about 162 MB, where it was 334.
Measured in the running game: he holds 153 MB and she 153 MB, and the whole Dunk counts **406 MB with him and with her** (today's 313, 510 before). The other modes come with
their pictures.

His eleven maps are 259 MB and hers 227 MB, because the computer files hold plain pictures. That is one body. **Before the opponents and teammates change over on a
computer, the maps have to be shared or made smaller**: his two hair maps at half size give back 32 MB, the three shine maps at half size 48 MB, and compressed maps
(as the phone files already have) about three quarters of all of it.
