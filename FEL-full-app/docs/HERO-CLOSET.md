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
| **Skin tone** | Closet | 12 swatches, or any human hex | **Shown**, all of them | the body's own skin map with the player's tone in place of its mean; pores, palms, lips and knuckles are kept as a ratio, and a paler skin keeps less of it. No new map, no extra draw |
| **Hair colour** | Closet | 10, or any hex | **Shown** | the same, on the modelled hair (on a phone by its place on the sheet). Brows and the shaved sides stay dark: they are painted into the face |
| **Hair style** | Closet | 35 | Its own cut ("Fade"): **shown**. Other styles: today's body until each has been looked at on this head | the Closet's own code-built hair, fitted to this head. The body's modelled hair stands for "Fade", the style every account starts with |
| **Hair extras** (a second colour, beads, cuffs, bands) | Creator | | Shown where the style is | the same code |
| **Beard** | Creator | 7 | Today's body | the face has a beard shadow painted in; a second one over it was not good enough to accept |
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
| **Headband, chain, sleeve, wristbands** | Closet | | Today's body until each has been looked at on this body | the same code that hangs them today, measured off the same 22 joints |
| **Lab Visor** | Closet | | Today's body | a Creator part; it hangs on the same joint, but was not judged on this head |
| **Creator work**: parts, body paint, marks, Creator clothes, full suit, hidden parts, special eyes | Creator | | Today's body | paint and parts are placed on the kit body's own skin chart; this body has another one. Big: a second chart, or a projection |
| **Equipped card** | Closet | | As before | it colours the ring under the player, not the body |

**What a brand-new player has.** A guest has nothing saved: the default face and colours, and in 1v1 the sport's own kit. A new signed-in
account is given the default face (medium brown skin, "Fade", black hair, brown eyes) and the three free starters. Neither chose any of it, so
both get the finished body **as made**.
