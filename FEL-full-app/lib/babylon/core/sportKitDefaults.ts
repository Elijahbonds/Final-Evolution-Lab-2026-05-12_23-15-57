// sportKitDefaults — the per-sport DEFAULT kit (owner decision 2026-09-05: "Per-sport defaults").
//
// Until today the hero wore one outfit in every sport: the Closet's catalogue default (`top_lab`, `shorts_court`,
// `shoes_flight`) on /play, and the body's FIRST garment per slot in the dev harness (kit.applyKit's fallback). A
// gi-less karate fighter and a tennis player in boots read wrong. This table names a kit per sport from the garments
// the body actually carries (scripts/avatar/mpfb/dress-kit.py — two tops, two shorts, two shoes; ids from
// lib/closet/wearable-catalog.ts, never invented here).
//
// RULE: a Closet pick always wins. The sport default fills only a slot the Closet left empty, or every slot when no
// Closet answered (guests, the dev harness, rivals spawned from the kit body). applyKit consults it; nothing else.
//
// Keyed by the harness's `def.modeId` (what ModeHarness stamps on `scene.metadata.felModeId`); the registry keys
// that differ from their modeId (snowboard_slalom→snowboard, derby→baseball, penalty→soccer, karate_vs→karate-vs)
// are listed too so either name resolves.
import { WEARABLES } from '../../closet/wearable-catalog';
import type { KitSlot } from './kit';
import { feel } from '../../feel-panel/feel';
import { SEWN_BASEBALL, clothGiOn, clothTailoredOn } from './clothTailored';

export type SportKit = Readonly<Record<KitSlot, string>>;

// The two tops: `top_lab` is the crude tee (MakeHuman elvs_crude_t-shirt — the plainer, looser cut);
// `top_bonds` is the keyhole tank (the jersey read). Shorts: `shorts_court` and `shorts_glitch` are the SAME
// source garment and share one material today (measured 2026-09-05), so `shorts_court` is the plain short.
// Shoes: `shoes_evo` is the hi-top; `shoes_flight` is the low trainer once garmentFixes brings it to the ankle.
const COMBAT: SportKit = { tops: 'top_lab', shorts: 'shorts_court', shoes: 'shoes_evo' };
const BOARD: SportKit = { tops: 'top_lab', shorts: 'shorts_court', shoes: 'shoes_flight' };
const COURT: SportKit = { tops: 'top_bonds', shorts: 'shorts_court', shoes: 'shoes_evo' };
const FIELD: SportKit = { tops: 'top_bonds', shorts: 'shorts_court', shoes: 'shoes_flight' };
// owner approval 2026-09-05 ("skinning of the rigs"): the Meshy baseball jersey, fitted and skinned in Blender, ships as a kit pack.
// QA P1-04 (2026-09-27): in the batting stance that jersey tears — skin through the back and shoulder, shards past the hip
// (lane capture of /dev/mode/derby). Until its skinning is fixed (routed: a garment job), the derby's DEFAULT top is the
// plain tee the body carries natively (captured in the same stance: no tear). The jersey stays in the catalogue: a Closet
// pick still wins.
export const BASEBALL_JERSEY = 'top_baseball';
const BASEBALL: SportKit = { tops: 'top_lab', shorts: 'shorts_court', shoes: 'shoes_flight' };
const BASEBALL_SEWN: SportKit = { ...BASEBALL, tops: BASEBALL_JERSEY };
const COMBAT_GI: SportKit = { tops: 'top_gi', shorts: 'pants_gi', shoes: 'shoes_evo' };   // lane/cloth-bar: art.clothGi, the karate match alone
const FOOTBALL: SportKit = { tops: 'top_football', shorts: 'shorts_court', shoes: 'shoes_flight' };   // the Meshy football jersey (kit pack)

/** Every mode without its own row wears this — the court fit, the body's most complete read. */
export const FALLBACK_KIT: SportKit = COURT;

export const SPORT_KIT_DEFAULTS: Readonly<Record<string, SportKit>> = {
  // combat
  karate: COMBAT, 'karate-vs': COMBAT, karate_vs: COMBAT, mixedcombat: COMBAT, duel: COMBAT, showdown: COMBAT,
  // board
  skateboard: BOARD, surf: BOARD, snowboard: BOARD, snowboard_slalom: BOARD, bigair: BOARD,
  // court
  tennis: COURT, tiebreak: COURT, volleyball: COURT, onevone: COURT, threevthree: COURT, dunk: COURT, dunkduel: COURT, threepoint: COURT,
  carnival: COURT,
  // field / track / studio — a jersey and the low trainer
  football: FOOTBALL, sprint: FIELD, soccer: FIELD, penalty: FIELD, baseball: BASEBALL, derby: BASEBALL, golf: FIELD,
  gymnastics: FIELD, dance: FIELD,
};

/** lane/kit-mac-jobs (JERSEY-BUILD-STEPS §7: "make it the court modes' default top"): with `kit.newJerseys` on, the basketball
 *  modes' default top is the new basketball jersey, which only the garment set carries (kitGarmentSet.ts). assumption: the
 *  basketball modes only — tennis and volleyball share the COURT kit but not the jersey. A body without the set (the knob on but
 *  the file missing, a forge rival) does not carry it, and applyKit falls to the slot's first top, as for any item it lacks. */
export const BASKETBALL_JERSEY = 'top_basketball';
/** Knob `kit.newJerseys`: 1 = the basketball and football jerseys of the garment set on the kit bodies (kitGarmentSet.ts) and the
 *  basketball jersey as the basketball modes' default top; 0 = today's tops (the default). */
export const NEW_JERSEYS = 1;   // owner 2026-11-18 pick (3) from the contact sheet (was 0)
export const BASKETBALL_MODES: ReadonlySet<string> = new Set(['onevone', 'threevthree', 'dunk', 'dunkduel', 'threepoint', 'carnival']);

/** The default kit for a mode; an unknown or missing id takes FALLBACK_KIT. Pure apart from the `kit.newJerseys` knob. */
export function sportKitDefault(modeId: string | null | undefined): SportKit {
  const kit = (modeId && SPORT_KIT_DEFAULTS[modeId]) || FALLBACK_KIT;
  if (modeId && BASKETBALL_MODES.has(modeId) && feel('kit.newJerseys', NEW_JERSEYS) >= 1) return { ...kit, tops: BASKETBALL_JERSEY };
  if (SEWN_BASEBALL && kit === BASEBALL && clothTailoredOn()) return BASEBALL_SEWN;   // lane/cloth-bar (2026-12-29): the garment job the note above waits for; off while the tailor's shirt tears in the batting stance too
  if (clothGiOn(modeId)) return COMBAT_GI;
  return kit;
}

/** lane/one-look-b (2026-12-24): the colours a GUEST wears where a mode puts no player palette on him, so he kept the cloth's own
 *  charcoal (#383840) on both the jersey and the shorts. It read silver-white while the added jerseys were lit inside out (kitGarmentSet);
 *  lit rightly it is grey on grey. The hoops modes take the player's own default pair, as 1v1 and the Dunk always have; football takes a
 *  pale ice home jersey, against the red rivals, the blue blockers and the pitch. Only these modes wear a jersey that fix changed. */
export interface GuestColours { jersey: string; shorts: string }
const HOOPS_GUEST: GuestColours = { jersey: '#00E5FF', shorts: '#0b1220' };
export const GUEST_COLOURS: Readonly<Record<string, GuestColours>> = {
  dunkduel: HOOPS_GUEST, carnival: HOOPS_GUEST, football: { jersey: '#b2ccd8', shorts: '#0b1220' },
};

/** The colours a guest wears in a mode, or none: a gi is white on the player (the rival keeps the red his mode gives him). */
export const guestColours = (modeId: string | null | undefined): GuestColours | undefined => (!modeId ? undefined : clothGiOn(modeId) ? GI_WHITE : GUEST_COLOURS[modeId]);
const GI_WHITE: GuestColours = { jersey: '#f1efe8', shorts: '#f1efe8' };

/** Ids the catalogue sells for the three kit slots — what a table entry must be drawn from. */
export function catalogueKitIds(): ReadonlySet<string> {
  return new Set(WEARABLES.filter((w) => w.slot === 'tops' || w.slot === 'shorts' || w.slot === 'shoes').map((w) => w.itemId));
}
