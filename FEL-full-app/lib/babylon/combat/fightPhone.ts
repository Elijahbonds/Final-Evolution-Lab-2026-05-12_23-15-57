// FIGHT PHONE (lane/fight-perf, owner 2026-12-17: "Combat gets health and energy bars plus specials, finishers and ultimates"; the
// combat lane built both and shipped them at 0 because four of the fighting modes read over their phone rows with both at 0). The
// switches that bring the fighting modes inside their `lib/babylon/config/mobileBudget.json` rows on the PHONE tier, so the bars and
// the supers can be measured inside them. Every one is phone-only (`felTier === 'mobile'`); desktop, TV and the high tier draw exactly
// what they drew. No row is raised; no feel number (damage, timing, speed, hit-stop, camera distance) is touched.
//
//   perf.fightPhoneFx    the fights' particles held to each mode's row (ParticleBudget's per-mode phone ceilings: Showdown, Duel, Mixed
//                        Combat), the dojo's petals and the chi aura's motes sized to fit beside a hit
//   perf.fightPhoneSet   the arena's static set merged by material (the cage's rope panels, rails, posts and bands; the pads), the
//                        fighters' blinking or moving bits kept out of the phone's cached shadow bake, the far scenery thinned
//   perf.hordePhoneBodies  the horde's bodies on a phone: each agent loads its lighter body (the LOD set's KTX2 maps, CharacterLibrary's
//                        `phoneLod`)
//   perf.fightPhonePlain the horde's agents and the fights' onlookers on a phone wear no dealt accessories (sleeves, chains, bands): a
//                        LOOK CUT, said in the report; the two fighters keep theirs
//   perf.hordePhoneCrowd the horde on a phone stands no onlookers round the ring (it stood 4): a LOOK CUT, said in the report
//   perf.hordePhoneSet   the horde (the Hundred) takes the three set cuts above (fightPhoneSet, fightPhonePlain, fightPhoneFar) only
//                        with this on too: the duels ship them, the horde, still over its draws row with every looks-only cut, stays
//                        as it was until the owner picks (docs/FEEL-PANEL.md "fight-perf")
//   perf.fightPhoneFar   the dojo fights on a phone draw no scenery whose every copy stands beyond FIGHT_FAR_M of the mat (the back
//                        wall line and its trees) nor the two apron stones and two lone side trees (FIGHT_PHONE_TRIM): a LOOK CUT; the
//                        owner's dojo pavilion (18 m) stays
//
// Each is 0 = exactly as before. Each ships 1 only where it was measured inside every fight row it touches (docs/FEEL-PANEL.md,
// "fight-perf").
import { feel } from '@/lib/feel-panel/feel';

export const FIGHT_PHONE_FX = 1;   // SHIPPED ON (lane/fight-perf, measured: docs/FEEL-PANEL.md "fight-perf"); 0 = as before
export const FIGHT_PHONE_SET = 1;   // SHIPPED ON (lane/fight-perf, measured: docs/FEEL-PANEL.md "fight-perf"); 0 = as before
export const HORDE_PHONE_BODIES = 1;   // SHIPPED ON (lane/fight-b, measured: docs/FEEL-PANEL.md "fight-b"): the texture row needs it (115 MB on a row of 98 without)
export const FIGHT_PHONE_PLAIN = 1;   // SHIPPED ON (lane/fight-perf, measured: docs/FEEL-PANEL.md "fight-perf"); 0 = as before
export const HORDE_PHONE_CROWD = 0;   // ships off: the horde waits on the owner (docs/FEEL-PANEL.md "fight-perf")
export const FIGHT_PHONE_FAR = 1;   // SHIPPED ON (lane/fight-perf, measured: docs/FEEL-PANEL.md "fight-perf"); 0 = as before
export const HORDE_PHONE_SET = 0;   // ships off: the horde waits on the owner (docs/FEEL-PANEL.md "fight-perf")
// lane/fight-b: the horde's one-mesh bodies (combat/hordeBody.ts; docs/FEEL-PANEL.md "fight-b")
export const HORDE_BAKED_BODY = 1;   // SHIPPED ON (lane/fight-b, measured: docs/FEEL-PANEL.md "fight-b"): 1 = each agent and onlooker drawn as one baked mesh on its own skeleton; 0 = as before
export const HORDE_FULL_NEAR = 0;    // with it on: how many of the nearest agents keep their full body (0 to 2)
export const FIGHT_PHONE_ONE_FX = 1;   // SHIPPED ON (lane/fight-b, measured: docs/FEEL-PANEL.md "fight-b"): 1 = the auras and rings in one draw, the cracks in one (combat/fightFxOne.ts); 0 = each its own
export const FIGHT_PHONE_FOLD = 1;     // SHIPPED ON (lane/fight-b, measured: docs/FEEL-PANEL.md "fight-b"): 1 = the venue structures of one surface joined (combat/fightSetFold.ts); 0 = one mesh a colour
export const FIGHT_PHONE_TIGHT = 1;    // SHIPPED ON (lane/fight-b, measured: docs/FEEL-PANEL.md "fight-b"): 1 = Karate VS, Showdown and the horde: smoke, chunks, afterimages and glitches only into room left (ParticleBudget)
export const BR_BAKED_BODY = 0;        // SHIPPED ON (lane/fight-b, measured: docs/FEEL-PANEL.md "fight-b"): 1 = the battle royale's rivals drawn as one baked mesh each (combat/hordeBody.ts); 0 = as before
export const ADVENTURE_PHONE_STREAKS = 1;   // SHIPPED ON (lane/fight-b, measured: docs/FEEL-PANEL.md "fight-b"): 1 = the adventure yard's speed streaks and grind sparks held to its phone row; 0 = 300 and 140
/** The yard's caps on a phone (its row is 24 live particles; the story's own row is 80 and keeps its 48 and 24). [new numbers] */
export const ADVENTURE_PHONE_CAPS = { streaks: 14, sparks: 8 } as const;

type Md = { felTier?: string; felModeId?: string } | null | undefined;
const onPhone = (scene: { metadata?: unknown }): boolean => (scene.metadata as Md)?.felTier === 'mobile';

export const fightPhoneFxOn = (): boolean => feel('perf.fightPhoneFx', FIGHT_PHONE_FX) >= 0.5;
export const fightPhoneSetOn = (): boolean => feel('perf.fightPhoneSet', FIGHT_PHONE_SET) >= 0.5;
export const hordePhoneBodiesOn = (): boolean => feel('perf.hordePhoneBodies', HORDE_PHONE_BODIES) >= 0.5;
export const fightPhonePlainOn = (): boolean => feel('perf.fightPhonePlain', FIGHT_PHONE_PLAIN) >= 0.5;

/** The phone tier with `perf.fightPhoneSet` on. */
export function fightPhoneSet(scene: { metadata?: unknown }): boolean { return onPhone(scene) && fightPhoneSetOn(); }
/** The phone tier with `perf.hordePhoneBodies` on. */
export function hordePhoneBodies(scene: { metadata?: unknown }): boolean { return onPhone(scene) && hordePhoneBodiesOn(); }
/** The phone tier with `perf.fightPhonePlain` on. */
export function fightPhonePlain(scene: { metadata?: unknown }): boolean { return onPhone(scene) && fightPhonePlainOn(); }
export const hordePhoneCrowdOn = (): boolean => feel('perf.hordePhoneCrowd', HORDE_PHONE_CROWD) >= 0.5;
/** The phone tier with `perf.hordePhoneCrowd` on. */
export function hordePhoneCrowd(scene: { metadata?: unknown }): boolean { return onPhone(scene) && hordePhoneCrowdOn(); }
export const fightPhoneFarOn = (): boolean => feel('perf.fightPhoneFar', FIGHT_PHONE_FAR) >= 0.5;
/** The phone tier with `perf.fightPhoneFar` on. */
export function fightPhoneFar(scene: { metadata?: unknown }): boolean { return onPhone(scene) && fightPhoneFarOn(); }
/** Scenery past this distance from the mat's centre (m, every copy of it) is not drawn on a phone with `perf.fightPhoneFar` (TUNED, new):
 *  the dojo set's back wall line (34 m) and its tree line (30 m) go; its pavilion (18 m), pines (16 m) and banners (13 m) stay. */
export const FIGHT_FAR_M = 25;
/** …and, with the same knob, the dojo set's two apron stones (venuePropSets 'dojo' NEAR: rock_smallFlatA, rock_smallG at the mat's corners)
 *  and its two lone flanking trees (the mini-arena 'tree' at (-11, -8) and the 'tree_pineRoundA' at (11, -9)); a model of two parts is two
 *  draws. Measured: Showdown stood 100-102 draws on its row of 99 with the stones alone. A LOOK CUT, said in the report. The pine ring,
 *  the columns, the statue, the banners and the pavilion stay. */
export const FIGHT_PHONE_TRIM: readonly string[] = ['rock_smallFlatA', 'rock_smallG', 'tree', 'tree_pineRoundA'];
export const hordePhoneSetOn = (): boolean => feel('perf.hordePhoneSet', HORDE_PHONE_SET) >= 0.5;
/** The horde's gate on the set cuts: fightPhonePlain for the horde's agents and onlookers. */
export function hordePhonePlain(scene: { metadata?: unknown }): boolean { return fightPhonePlain(scene) && hordePhoneSetOn(); }
export const hordeBakedBodyOn = (): boolean => feel('perf.hordeBakedBody', HORDE_BAKED_BODY) >= 0.5;
/** The phone tier with `perf.hordeBakedBody` on. */
export function hordeBakedBody(scene: { metadata?: unknown }): boolean { return onPhone(scene) && hordeBakedBodyOn(); }
/** perf.hordeFullNear: the nearest agents that keep their full body (0 to 2). */
export const hordeFullNear = (): number => Math.max(0, Math.min(2, Math.round(feel('perf.hordeFullNear', HORDE_FULL_NEAR))));
export const fightPhoneTightOn = (): boolean => feel('perf.fightPhoneTight', FIGHT_PHONE_TIGHT) >= 0.5;
/** The phone tier with `perf.fightPhoneOneFx` on. */
export function fightPhoneOneFx(scene: { metadata?: unknown }): boolean { return onPhone(scene) && feel('perf.fightPhoneOneFx', FIGHT_PHONE_ONE_FX) >= 0.5; }
/** The phone tier with `perf.fightPhoneFold` on. */
export function fightPhoneFold(scene: { metadata?: unknown }): boolean { return onPhone(scene) && feel('perf.fightPhoneFold', FIGHT_PHONE_FOLD) >= 0.5; }
/** The yard's streak and spark caps on this scene (null = the systems' own sizes). */
export function adventurePhoneCaps(scene: { metadata?: unknown }): { streakCap: number; sparkCap: number } | null {
  return onPhone(scene) && feel('perf.adventurePhoneStreaks', ADVENTURE_PHONE_STREAKS) >= 0.5 ? { streakCap: ADVENTURE_PHONE_CAPS.streaks, sparkCap: ADVENTURE_PHONE_CAPS.sparks } : null;
}
/** lane/fight-b: 1 = on a phone the battle royale's still island pieces are drawn as one mesh a surface, its chests are shadow movers, and at most
 *  BR_PHONE_PARTICLES are alive (the bots' far fights each throw full sparks: 783 measured on a row of 591). Look cut: the sparks. */
export const BR_PHONE_SET = 0;
/** [new number] Under the row of 591, with room for the few each late burst keeps. */
export const BR_PHONE_PARTICLES = 480;
export const brPhoneSetOn = (): boolean => feel('perf.brPhoneSet', BR_PHONE_SET) >= 0.5;
export function brPhoneSet(scene: { metadata?: unknown }): boolean { return onPhone(scene) && brPhoneSetOn(); }
/** [new numbers] With perf.brPhoneSet: the rivals in view that keep their bodies, the distance inside which one always does, and the hold (m) that
 *  stops two at like distances trading every frame. The row counts four people: you and three. */
export const BR_BODIES_MAX = 3;
export const BR_BODY_NEAR_M = 15;
export const BR_BODY_HOLD_M = 3;
/** Pure: how each rival inside the skinned range is drawn. Out of view: nothing. In view: the nearest BR_BODIES_MAX and any inside
 *  BR_BODY_NEAR_M as a body; the rest wear the stand-in a rival past 55 m already wears. `was`: drawn as a body last frame. */
export function brBodyLooks<T extends { d: number; inView: boolean; was: boolean; look: 'body' | 'stand-in' | 'none' }>(rivals: T[]): T[] {
  const key = (r: T): number => r.d - (r.was ? BR_BODY_HOLD_M : 0);
  const seen = rivals.filter((r) => r.inView).sort((a, b) => key(a) - key(b));
  for (const r of rivals) r.look = 'none';
  seen.forEach((r, i) => { r.look = i < BR_BODIES_MAX || r.d <= BR_BODY_NEAR_M ? 'body' : 'stand-in'; });
  return rivals;
}
/** The phone tier with `perf.brBakedBody` on. */
export function brBakedBody(scene: { metadata?: unknown }): boolean { return onPhone(scene) && feel('perf.brBakedBody', BR_BAKED_BODY) >= 0.5; }
