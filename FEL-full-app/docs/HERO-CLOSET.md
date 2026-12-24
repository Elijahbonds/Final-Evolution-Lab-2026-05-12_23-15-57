# The finished player and the Closet (lane/hero-closet, 2026-12-24)

Owner, 2026-12-24: the finished character is the body he wants on the player in 1v1. This page says what of a player's own look that body can
show, who gets it, and what is still needed. The knob is **`art.heroOne`**, which ships **0** (today's player, nothing new loads):

| value | what happens in 1v1 |
|---|---|
| 0 | as before |
| 1 | the preview hero-one shipped: every player gets the finished body as it was made, whatever they chose |
| **2** | **the finished body where every part of the player's look shows on it; everybody else keeps today's body, unchanged** |

The rule is one pure function, `lib/babylon/core/heroOneWho.ts`. It is asked once, before the body's file is fetched, so nothing swaps while a
match runs, and it writes its reason to the console (`[FEL-HERO] today's body: shoes: shoes_evo`). Nothing a player owns, saved or paid for is
read differently, written or priced: only which body stands in the match.

## 1. Everything a player can set or own

"As made" = already so in the file. "Shown" = done here, at spawn. "Today's body" = the rule leaves that player on the body of today.

| What | Who sets it, where | Choices | On the finished body | How, and how big |
|---|---|---|---|---|
| **Skin tone** | Closet | 12 swatches, or any hex | **Shown**, all 12 and any other human tone. A blue or a green one: today's body | the body's own skin map with the player's tone in place of its mean; pores, palms, lips and cheeks keep their own hue and shade. The palest swatches keep a pale skin's warmth, the deepest a floor and more contrast, so neither end loses the face. No new map, no extra draw |
| **Hair colour** | Closet | 10, or any hex | **Shown** | the same, on the modelled hair (on a phone by its place on the sheet). Brows and the shaved sides stay dark: they are painted into the face |
| **Hair style** | Closet | 35 | **Shown**: Fade (its own cut), Afro, Box Braids, Locs, Cornrows, Twists, Durag, Buzz, Cropped, Waves, High-Top Fade, Taper, Drop Fade, Mohawk, Frohawk, Spiky, Swept, Mullet. The other 17: today's body | the Closet's own code-built hair, fitted to this head. The body's modelled hair stands for "Fade", the style every account starts with. Bald waits because his stubble is painted into the scalp; long and tied styles and wraps wait for section 3's reason |
| **Hair extras** | Creator | a second colour; beads, cuffs, bands | The second colour: **shown**. The rest: today's body | the same code; the small pieces were not judged |
| **Beard** | Creator | 7 | Today's body | the code-built beard was tried on him and rejected: its edge breaks up on this jaw |
| **Eye colour** | Closet | 7, or any hex | **Shown** | the iris only, streaks and pupil kept |
| **Face shape, eye shape, brows, mouth, nose** | Closet | 5 to 7 each | The default of each: as made. Any other: today's body | the file carries expressions, not face shapes. Needs the face shapes in the body file (section 5) |
| **Face sliders** (the 7 baked ones, plus sculpting) | Closet, Creator | 0 to 1 | Today's body | same |
| **Body: man / woman / the owner's scan** | Athlete Creator | 3 | Man only | a woman needs her own finished body (section 5) |
| **Height and build** | Athlete Creator | 90 to 110 % | 100 % only | 1v1 draws everybody at one size on purpose, so this keeps today's body for a player who chose a frame, rather than guess |
| **Sculpted body, girth** | Creator | | Today's body | needs the shape morphs the kit body has |
| **Jersey, shorts, shoes: colours** | Athlete Creator, Creator, or the item's own | any hex | **Shown** | the three painted colours of the kit (cloth, panels and lettering, trim) are split in the shader and the player's go in: jersey, shorts and shoes each their own, the trim in the accent. Folds and stitching stay |
| **Number and name** | Closet | 0 to 99, 12 letters | **Shown** | drawn once into one 512 x 384 mask where the painted number sits, front and back; the name goes over the back number. The chest keeps its lettering |
| **Free starters**: Lab Compression Tee, Court Shorts, Flight Trainers | every account | | Stood for by the modelled kit, in the player's colours | `assumption:` they are what an account is born in, not something a player picked or paid for |
| **Bought and earned garments** (Bonds, Diamond Club and Gridiron jerseys, Glitch Shorts, Evolution Low-Tops, everything from the season pass) | Closet | | **Today's body** | each is its own modelled garment. A finished version of an item can be added to the file one at a time (section 5) |
| **Headband, chain, sleeve, wristbands** | Closet | | Today's body | tried on him and rejected: the headband stands off his brow, the sleeve cuts into his arm, the chain goes under his collar. Small: measure them on this body's own surface |
| **Lab Visor** | Closet | | Today's body | a Creator part; it hangs on the same joint, but was not judged on this head |
| **Creator work**: parts, body paint, marks, Creator clothes, full suit, hidden parts, special eyes | Creator | | Today's body | paint and parts are placed on the kit body's own skin chart; this body has another one. Big: a second chart, or a projection |
| **Equipped card** | Closet | | As before | it colours the ring under the player, not the body |

**What a brand-new player has.** A guest has nothing saved: the default face and colours, and in 1v1 the sport's own kit. A new signed-in
account is given the default face (medium brown skin, "Fade", black hair, brown eyes) and the three free starters. Neither chose any of it, so
both get the finished body **as made**.

## 2. Who gets which body at 2

| player | body | why |
|---|---|---|
| a guest | finished, as made | nothing saved |
| an account that never changed anything | finished, as made | it wears what it was born in. An equipped card's colour is the ring's, not the look's |
| a man who chose skin, eyes, hair colour, one of the 18 styles, colours, a number, a name | finished, in all of it | every part shows |
| any bought or earned jersey, shorts or shoes | today's | it would go missing |
| any worn accessory, a beard, another hair style | today's | not good enough on this body yet |
| a face option other than the default, a slider, any sculpting | today's | the file has no face shapes |
| Creator parts, paint, marks, clothes, suit, hidden parts, special eyes | today's | placed on the other body's chart |
| a woman, the owner's scan, another height or build | today's | one man cannot stand for them |
| a look that could not be read (the network failed) | today's | the default would be a guess, and a guess could hide something |
| a device drawing through WebGPU, with a look of its own | today's | the recolouring is written for WebGL, which the game uses |

If the body's file will not load, or his look will not go on, the player gets today's body before the first frame.

## 3. Women, and anyone who never said

A player who chose the woman's body never gets this one. An account that never chose a body reads as a man everywhere in the game, so a woman may
have picked only her hair. `assumption:` long and tied styles, puffs, knots, buns, the hijab and the headwrap are read as "maybe a woman" and
stay on today's body until there is a finished woman. It can only be wrong in the safe direction: today's body, unchanged.

## 4. How the look goes on

- `heroOnePaint.ts`, one material plugin on the body's own materials. **No extra draw, no extra body map, and nothing read back from the GPU.**
  The one new texture is the number and name (512 x 384), only for a player with a look of their own.
- `heroOneDress.ts` finds everything by material and part **name**. What it needs to know about a file's maps is a small record; hero-one's is in the
  code, and a file can carry its own (section 5). A body nobody dressed never gets the plugin.
- Hair is the Closet's own (`lib/babylon/creator/hair`), fitted to a hidden rest copy of the body's parts that is thrown away at once.
- **Numbers set by eye** (`heroOnePaint.ts`): `SKIN_CONTRAST` 1.35 deepest to 0.32 palest; `PALE_WARM` over the palest swatches; `DEEP_FROM` and
  `DEEP_KEEP`, how dark a skin may get; `INK_OVER`, the cloth lightness where lettering turns from dark to light. All were judged with the bodies' form light
  at the 0.6 the owner approved.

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
7. **Face shapes** with the kit body's morph names (`faceLong` ... `browRaise`, and the preset shapes), on both files: that opens the largest group left out.
8. **A finished woman**, under the same names, and then other builds. `HeroCan` in `heroOneWho.ts` says what one body can show; a woman is a second record.
9. **Finished versions of the store's garments**, one outfit at a time. Each is one more id in `HeroCan.outfit`.

## 6. Other modes

1v1 is the only mode in `HERO_ONE_MODES`. The rule and the dressing ask nothing about the mode. What each group would need first:

- **3v3, 3-Point, Dunk, Dunk Duel**: the same kit is right. The phone budget has to be measured in each with the body in it, and the Dunk's own
  clips checked for tearing.
- **Football, baseball, tennis, volleyball, golf, karate, boxing**: their own outfit on the same body. A basketball kit there would be wrong, so today's body stays.
- **Skateboarding, racing, adventure**: they dress the player from the same identity, but have seats, boards and gear hung on the kit body's measurements.
- **The Closet, the Studio and the Creator** still show today's body. When this is switched on, the preview there should show the body that will play.
