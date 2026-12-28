# Your dunks beside the game's

Owner, 2026-12-25: *"Compare it to footage of me."* The same day you sent one dunk from two angles: a between-the-legs off a ball a friend holds
up. This page compares that dunk with the real video, and six others with your captures (a computer's reading of your body, as joints). Your
pictures are not in this project, on purpose: it is public.

Everything rebuilt here plays only with `anim.captureMovesOn` at 2 (it ships at 0).

## The between-the-legs, against your video

One body was fitted to both videos at once, frame by frame: it stays within 10 pixels of you in the front picture (which is 2158 high) and 3 in the
one from behind (960). Where both pictures blur, points were set by hand; then the clip was cleaned in Blender. `assumption:` your right arm
cannot be seen on the landing, so there it hangs.

| | You | The game today | The game, rebuilt |
|---|---|---|---|
| Before the jump | One long last stride, both arms thrown back, deep dip on two feet | A short step, ball at the chest | Your stride, arms and dip when the jump is off two feet |
| Take-off | Both arms swing up past the head | Nothing swings | Both arms swing up, off one foot too. They pass the head a tenth of a second after the feet leave |
| Under the leg | Off hand takes the ball high, one knee drives up, ball goes under that thigh at the top | A hurdle: legs split wide, ball under the front leg | Yours |
| The sweep | Out wide and long, then over the top | Close to the head | Out wide, elbow 122 degrees or more. A little more bent than you |
| The slam | Elbow 168 degrees, ball well over the head | Elbow 44 degrees, ball level with the head | Elbow 133 degrees, hand 32 cm over the head |
| After it | Trunk leans away 15 to 26 degrees, off arm straight out, legs open | Upright, arms down | Yours |
| Landing | Chest folds to the thighs, 79 degrees | 47 degrees | 77 degrees |

What still differs: the time. Your jump lasts 0.92 seconds and the contest's 2.1, because its height is a number you have already tuned. At your
own speed the rebuilt dunk matches you in every picture; in the game the same body is played slower, mostly in the hang.

### The new one: a single take (on since 2026-12-26, `anim.wholeDunkOn`)

The rebuilt dunk above had your joints on the game's own jump, and you called it awkward. The new one takes the body **and** its way through the air
from one take of yours, from the last stride to the end of the landing, at your speed. The world slows round it in the air instead of the body.

| | You | Game today | New |
|---|---|---|---|
| Last stride to the slam | 1.0 s | 1.45 s | 1.45 s (the same press window) |
| Feet off the floor to the slam | 0.62 s | 1.5 s, the body slowed | 1.1 s on the clock, 0.62 s of your movement: the world is slowed to about half for the middle of it |
| Head, highest | | 3.31 m | 2.73 m |
| A held pose in the air | none | yes | none |
| Landing | down, absorb, up | stands, dips, stands | down, absorb, up |

**Still not the same as you.** He is lifted 0.29 m over the rise, because he is shorter than you against the ring, and moved 0.28 m sideways and 0.20 m on to meet
its middle. The ring that is seen in the contest is about a third wider than a real one (0.30 m to the middle of the iron, a real one 0.23), so the ball looks a little small
going in; the gold ring that lights up after the slam is wider still (0.45 m) and waits for your word. With `anim.rigExtras` at 1 his fingers close on the ball and on the iron. The end of the dribble before the last stride still has a quick arm (today has a quicker one).

## What it taught the other dunks

The long stride, the arms, the off arm, the long arm at the ring and the deep landing now belong to every contest dunk. (Corrected 2026-12-25: off **one** foot the
arm swing did not play in a match until that day's fix.) Do your own takes agree?

| | In your takes | |
|---|---|---|
| Both arms swinging up at take-off | Tomahawk, two hand, power: hands at the head within a tenth of a second | Agrees |
| A long arm at the ring | 137 to 159 degrees on five of six; the two hand 98 | Agrees |
| A long last stride | 0.75 to 1.26 m between the feet | Agrees |
| Folding on the landing | Power 68 degrees, reverse 58, 360 49, two hand 40. Tomahawk 13 and windmill 10 | **Not on those two:** you land them tall. The contest has one landing for all |
| Arms thrown back before the jump | Only in the video | `assumption:` you do it on a real rim every time |
| Leaning away at the slam | 360 27 degrees, the others about 10 | It comes with the one-hand slam the tricks share; two hand and power keep their own |

Three things in the way of the dunk were covering your body, and are now out of it (same knob):

- A fixed chest pose was laid over every landing and slam. Your fold only reached 34 degrees under it.
- The contest jump is higher than a real one, so at the ring the arm had to fold. The drawn body now hangs up to 40 cm lower from the top of the
  jump until the ball is down, and gives it back on the way to the floor. The jump, the camera, the ball and the timing do not move. The very top
  of the jump looks 5 cm lower.
- A good slam could be called short because the new clip held the ball 10 to 20 cm from the ring (2 of 14 films). A ball that near for 0.3
  seconds now goes in. The press is judged exactly as before.

## Your captures against the game

The raw take: straight onto our player, not cleaned, not stretched, last steps to landing. → the game with the knob on.

| | Tomahawk | Two hand | Windmill | 360 | Reverse |
|---|---|---|---|---|---|
| Arm bent at the wind-up | 142 → 142° | — | 137 → 135° | 129 → 159° | — |
| Hand behind the shoulder at the wind-up | 16 → 14 cm | — | 2 → 4 cm | — | — |
| Tightest knee before take-off | 109 → 66° | 89 → 54° | 81 → 63° | 63 → 66° | 89 → 54° |
| Tightest hip before take-off | 74 → 92° | 107 → 102° | 111 → 93° | 78 → 92° | 97 → 102° |
| Higher foot, below the hips | 33 → 32 cm | 26 → 39 cm | 51 → 44 cm | 20 → 28 cm | 75 → 40 cm |
| Hand over the hips at the top | 97 → 95 cm | 87 → 96 cm | 97 → 106 cm | 99 → 82 cm | 92 → 97 cm |
| Take-off to the top of the hand | 0.58 → 1.28 s | 0.50 → 1.07 s | 0.55 → 1.27 s | 0.58 → 1.38 s | 0.47 → 1.02 s |

(— : the wind-up of that one is read at a different moment in the two, so the numbers cannot be set side by side.)

**The power slam is not in the table.** Its clip is your take at nearly your own speed (0.65 seconds of it played in 0.60), but in 1v1 a player who sprints in
always gets the tomahawk or the two-hand flush (filmed
at four stick speeds: 5.7 to 6.3 m/s each time, and the power slam is for under 5). It plays in the dunk duel and for a rival. So it could not be filmed beside the take the same way.

**What the clean-up changed:** under 6 degrees and 6 cm, except the left arm in one gather, which the camera had lost and which was bridged.
**What the game loses:** your run-up into each take (the contest has one gather off one foot and one off two), and your time. **Brought back:** the
arm swing, the stride, the long arm at the ring, the landing.

**Not right yet, today or rebuilt: the contest's two-hand slam is a one-hand slam when it meets the ring.** The second hand is 60 to 100 cm from the ball and only
comes up a quarter of a second later. The slam is chosen at the press, 0.12 seconds before the ring, and an arm cannot swing up in that time (tried, taken out: it
snapped). The cure is to keep both hands on the ball on the way up in every plain slam and let one go for the one-hand ones, as you do. In 1v1 the
two-hand flush is a different path and was not measured for this.

**Which takes can be trusted.** Good: My_Movie_123 (tomahawk), the two hand, the windmill from 1.9 to 4.8 seconds, the 360 and the power slam (left arm
lost for 7 frames). **Not proof of how you move:** the reverse after its landing (the floor drifts 20 cm and the arms are lost) and the height in
My_Movie_18. For those two, real video is needed.

## The time each dunk takes, in seconds

| Dunk | You: slam / landing | Contest today | Contest, rebuilt | 1v1, today and rebuilt |
|---|---|---|---|---|
| Between the legs | 0.61 / 0.92 | 1.60 / 2.23 | 1.52 to 1.60 / 2.13 to 2.22 | not in 1v1 |
| Tomahawk | 0.70 / 0.93 | 1.58 / 2.22 | 1.60 / 2.23 | 0.30 / 0.53 |
| Two hand | 0.68 / 0.97 | 1.42 / 2.07 | 1.48 / 2.08 | 0.30 / 0.53 |
| Windmill | 0.68 / 0.82 | 1.45 / 2.10 | 1.53 / 2.17 | 0.30 / 0.53 |
| 360 | 0.71 / 0.95 | **1.92 / 2.47** | **1.60 / 2.25** | 0.30 / 0.53 |
| Reverse | 0.73 / 0.82 | 1.47 / 2.08 | 1.43 / 2.05 | 0.30 / 0.53 |
| 360 between the legs | none filmed | **1.92 / 2.47** | **1.62 / 2.23** | not in 1v1 |

Counted from the feet leaving to the ball meeting the ring, then to the floor. The 1v1 numbers were measured on the tomahawk; the jump is the same for all.

**Did anything the player feels change?** With the knob at 0, nothing. With it at 2: every clip keeps its length, its contact moment, the jump, the press and
the window. "Nearer to life speed" means a shorter piece of your take was chosen for the same clip length. One thing does move: on the two 360s
the ball reaches the ring 0.3 seconds sooner than today, because the hand no longer hovers beside it. **That needs your yes.** The other
differences in the table are 0.08 seconds or less: two films of the same rebuilt dunk differ by as much.

## A choice for you: a quicker contest jump (not built)

One option, behind its own knob at 0. The contest's own clock runs 1.35 times faster from the take-off to the top, then as today; the hang
stays; and he falls to the floor at the speed of a real drop.

| | Today | With it | You |
|---|---|---|---|
| Take-off to slam | 1.4 to 1.6 s | about 1.2 to 1.4 s | 0.6 to 0.7 s |
| Take-off to landing | 2.1 to 2.2 s | about 1.75 to 1.85 s | 0.8 to 1.0 s |
| Slam window | 0.22 to 0.34 s long | the same length | |
| When the window opens | about 1.35 s after take-off | about 1.15 s | |

What it costs: about 0.2 seconds less to call a trick, and everyone has to learn the slam again. Tricks are thrown a third faster on the way up, still slower
than you throw them. `assumption:` these are worked out from the clock and the films, not measured. A jump as short as yours would need a lower
jump or a stronger pull down, and that changes what you tuned.

## Run it again

From `FEL-full-app/`, on the machine that has the takes. Nothing is sent anywhere.

```
npx tsx scripts/mocap/raw-take.mts /tmp/cmp "tomahawk=My_Movie_123:10.9-13.6" "power=IMG_0185:0-3"
python3 scripts/mocap/dunk-compare.py /tmp/cmp /tmp/cmp/dunks "tomahawk=/path/tomahawk.json:TOMAHAWK"
```

The first line lays the raw take on our player: no cleaning, no change of time, nothing cut but the seconds you name. The second draws it
beside the game's dunk and prints the table. The game's side is a file from `scripts/probes/motion-bar/film-ext.mjs` (the dunk mode) or
`dunk-ext.mjs` (1v1).

## With real footage of you

Any video works: a phone, a broadcast, one camera, even a few stills. Side-on or from the front corner at rim height is best, the whole body in
the picture, 60 pictures a second or more.

**Your pictures never leave the machine.** The tool refuses to write inside a git folder, because this project is public.

1. See the video as numbered frames, and note the seconds of the five moments:

   ```
   python3 scripts/mocap/dunk-vs-video.py sheet /tmp/me/dunk.mp4 /tmp/me/out --from 2 --to 5
   ```

2. Lay our dunk beside them. `--view` is where the camera stood: 0 in front of you, 90 at your left side, -90 at your right. `--tilt` below 0 is
   a low camera looking up.

   ```
   python3 scripts/mocap/dunk-vs-video.py lay /tmp/me/dunk.mp4 /tmp/me/out --body /tmp/cmp --dunk /path/tomahawk.json \
     --at off=2.10,wind=2.42,top=2.55,slam=2.66,land=3.00 --view 60 --tilt -10
   ```

   Stills instead of a video: give the folder, and file names in place of the seconds (`off=IMG_1.jpg,top=IMG_2.jpg`).

3. For an exact camera, mark four or more joints in one or more of the pictures, in pixels, and leave `--view` out. The tool then works out
   where the camera stood and says how far your pose is from ours:

   ```
     --points "top:Head=512,220;Hips=530,410;RightHand=560,120;LeftFoot=500,600;RightFoot=590,590"
   ```

The picture is `/tmp/me/out/beside.jpg`: you on top, our dunk below, same moment, same angle, same size. Tested on a picture of our own body from
a known camera: it found the camera again to the degree. The dunk
above was compared with cameras worked out the same way, from the rim, the board and the floor of your two videos. It works with
a distant camera's picture; a phone very close under the rim bends the picture and the match gets rougher.
