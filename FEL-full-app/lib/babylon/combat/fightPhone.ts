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
//   perf.fightPhoneFar   the dojo fights on a phone draw no scenery whose every copy stands beyond FIGHT_FAR_M of the mat (the back
//                        wall line and its trees): a LOOK CUT, said in the report; the owner's dojo pavilion (18 m) stays
//   perf.hordePhoneInkNear the horde's agents on a phone wear the ink contour only within HORDE_INK_NEAR_M of you (a far agent's line is
//                        a pixel on a phone, and two draws per part): a LOOK CUT, said in the report; a hit's rim flash still shows
//
// Each is 0 = exactly as before. Each ships 1 only where it was measured inside every fight row it touches (docs/FEEL-PANEL.md,
// "fight-perf").
import { feel } from '@/lib/feel-panel/feel';

export const FIGHT_PHONE_FX = 0;
export const FIGHT_PHONE_SET = 0;
export const HORDE_PHONE_BODIES = 0;
export const FIGHT_PHONE_PLAIN = 0;
export const HORDE_PHONE_CROWD = 0;
export const FIGHT_PHONE_FAR = 0;
export const HORDE_PHONE_INK_NEAR = 0;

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
export const hordePhoneInkNearOn = (): boolean => feel('perf.hordePhoneInkNear', HORDE_PHONE_INK_NEAR) >= 0.5;
/** The phone tier with `perf.hordePhoneInkNear` on. */
export function hordePhoneInkNear(scene: { metadata?: unknown }): boolean { return onPhone(scene) && hordePhoneInkNearOn(); }
/** An agent farther than this from the player (m) draws no ink contour on a phone with `perf.hordePhoneInkNear` (TUNED, new): past a
 *  strike's reach and the orbit ring, the bodies waiting their turn. */
export const HORDE_INK_NEAR_M = 5;
/** …once it has stood that far for this long (s), so a body knocked back for a moment keeps its line (and its rim flash). */
export const HORDE_INK_FAR_SEC = 1;
/** Pure: does a body draw its ink now? `farFor` = how long it has stood past HORDE_INK_NEAR_M (s; 0 = it is near). */
export function inkNearWanted(farFor: number): boolean { return farFor < HORDE_INK_FAR_SEC; }
