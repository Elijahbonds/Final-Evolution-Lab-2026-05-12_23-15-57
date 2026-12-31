# The tailor: how to make a garment

`scripts/avatar/tailor/` cuts, sews, drapes, bakes and packs clothes for a body. One command, no hand steps, about five minutes a body. What it has made and what is not right yet:
`docs/handoff/cloth-bar.md`.

**Once:** `npx tsx scripts/avatar/hero-one/make.mts --setup` (Blender as a module and the free packs, on your computer, never in the project). Then `PY=~/.fel-character/py/bin/python`.

**Make what exists**

```
$PY scripts/avatar/tailor/make.py --who male --h .0085                             jersey, T-shirt, court shorts   (female, hero_one, cast_one)
$PY scripts/avatar/tailor/make.py --who male --h .0085 --legs joggers --tops sweat  sweatshirt and joggers
   --again   keep the drape, redo weights, clearance, nets and pictures (2 minutes): for everything but a new cut or a new ease
$PY scripts/avatar/tailor/outfit.py --id <id> --who male --wear sweat,joggers --out <dir>     one Closet file; check it with scripts/outfit-validate.ts
$PY scripts/avatar/tailor/uniforms.py --who male                                 football and baseball shirts on the T-shirt's drape (after make.py)
$PY scripts/avatar/tailor/carry.py --prints ~/fel-tailor/prints                    the same clothes on the 24 rivals (after prints.mts)
python3 scripts/avatar/tailor/keep.py <old sets> <new sets> <out> --new tee       after the ones above, when only one cloth was meant to change: all else as it was, byte for byte
$PY scripts/avatar/tailor/arms.py --who male [--gi]                             what a raised arm does to the sleeve, one offset a point (after make.py, uniforms.py; --gi after gi.py). Prints how far the cloth hangs in poses it never saw
$PY scripts/avatar/tailor/far.py                                                 the Coast townsfolk's shirts for a phone's light bodies (after carry.py): as many triangles as the old one or fewer, no heavier
$PY scripts/avatar/tailor/gi.py --who male                                      the karate gi and its belt (5 minutes; --again 2; --pack only writes the files)
$PY scripts/avatar/tailor/gi.py --rivals ~/fel-tailor/prints/wear.json             the same on the six rivals of the karate cast (2 minutes)
```

**Make a new one.** Give it a name and touch, in this order:

1. `pattern.py`: where it ends (`SLEEVE`, `HEM`, `ANKLE`), how far the taut surface stands off (`off`), its pieces (`cut_top`, `cut_shorts`), how deep its bands are (`band_of`).
2. `garment.py` `EASE`: how much wider than the body at chest, waist and hem. This is the fit. The rest hangs from it.
3. `make.py`: `ITEMS` (mesh name, which garment it replaces), `DESK` / `PHONE_H` (net spacing, picture size), `MOST` (triangle caps: a top 8,000, legs 6,000).
4. `mesh.py` `rows_of` for the edge (rolled hem, rib), `clothFolds.ts` `KNIT` for the weave on computers.

**Rules that cost a day each**

- Sew for the poses the game plays: `poses.json` is read off the running game (`probes/cloth-bar/poses.js`, `game_poses.py`). Read it again when clips change.
- Every sport, not the first one: the hoops poses are the first 112 of `poses.json`, 72 of the other sports follow (`probes/cloth-bar/wear.mts DUMP=`, `game_poses.py <dump> --add 72`). A T-shirt that is
  worn everywhere was sewn for hoops alone and opened at the shoulder under a bat, a golf club and a punch.
- Under the arm, "the nearest skin" of a hanging arm is as often the ribs. A sleeved top's shoulder is set with the arms OUT (`mesh.py yoke`), and its file says so (`armsOut`), so that the game cuts the skin under
  it in that pose too (`core/armsOut.ts`) and not in whatever pose the player happens to hold.
- Check a finished garment in every sport: `holds.py <dump> --who female --kinds tee,jersey` (what is seen of it: outside, inside, skin; a hole shows its inside, so counting skin misses it), then in the game
  `probes/cloth-bar/wear.mts` (the clothes check's rule in every clip of a mode), then look at the picture. A shoulder can still pass both and look torn.
- A sleeve and a trouser leg turn with the limb inside them, exactly (end of `learn`). Sharing a little weight with the chest lets the arm cut through.
- Clearance is measured at the corners AND the middles of edges (`off_the_skin`); a phone's net has 3 cm edges. A shirt's side is taken in where the arm presses (`room_for_arms`).
- What is worn under a garment holds it only where it is (`far` in `sim.py`).
- The drape, the bodies and their pictures live in `~/fel-tailor` and `~/fel-bodies`, outside the repo. No picture of an undressed body is saved in the repo, ever.
- A number that falls is not a picture that is right. The raised sleeve came within 2 cm of the simulation on average and was torn to pieces in the game. Draw it, in poses it was not fitted to, before believing the number.
- A material plugin that binds per draw (`hardBindForSubMesh`) must set `registerForExtraEvents = true`, or Babylon never calls it and says nothing (`pluginHardBind.test.ts`).
- Changed a rival's shirt? The Coast's townsfolk have a thinned copy: run `far.py` again (after `carry.py`).
- Change a garment's net and its raised-arm file is out of date: run `arms.py` again (`clothArms.test.ts` fails until you do).
- Look at it in the game, not in the tailor's viewer: `probes/cloth-bar/shots.mts` (today beside new, one frozen moment; `ROLE=opponent RIVAL=colt` for a rival) and `walk.mts` (in motion, and the replays).

**To put it in the game:** a kit garment goes into a set under `public/models/kits/sets/` (`pack.py write_set`, read by `kitGarmentSet.ts`, dressed by `clothTailored.ts`); a Closet outfit is
named in `lib/outfits/registry.ts` and brings its own shoe, because the outfit's file replaces the stand-in's shoes too.
