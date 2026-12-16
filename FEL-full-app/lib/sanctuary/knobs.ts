/**
 * THE SANCTUARY'S SWITCHES (lane/sanctuary; docs/SANCTUARY-PLAN.md §4). Each is a feel knob (lib/feel-panel/knobs.ts, group
 * "Sanctuary"); the mode reads them through feel(id, CONSTANT). Off restores the slice before it exactly. Every number [TUNE].
 * (sanctuary.noticeM lives with the life sim: lib/sanctuary/life.ts SANCTUARY_NOTICE_M.)
 */

/** sanctuary.residentsOn (slice 1): 1 = the species you did not pick live in the garden as hatchlings; 0 = your partner (and any
 *  Coast creature you met) only. */
export const SANCTUARY_RESIDENTS_ON = 1;
/** sanctuary.careOn (slice 2): 1 = feed, pet and play, and fruit to pick; 0 = the garden of slice 1 (look, no care). */
export const SANCTUARY_CARE_ON = 1;
/** sanctuary.careR (slice 2): the care card shows for the creature within this many metres of you. */
export const SANCTUARY_CARE_R = 2.8;
/** sanctuary.fruitRegrowSec (slice 2): a picked fruit grows back on its tree after this many seconds. */
export const SANCTUARY_FRUIT_REGROW_SEC = 45;
/** sanctuary.basketMax (slice 2): the most fruit you carry (all kinds together; at most save.ts BASKET_MAX). */
export const SANCTUARY_BASKET_MAX = 6;

// ── lane/finish-p6 (2026-12-15; phase 6 of docs/PLAN-FINISH-10PHASE.md: the care loop's feel, look and sound) ──
// (the care answer's switches live with it: careAnswer.ts SANCTUARY_CARE_ANSWER_ON and CARE_TURN_RATE, careSound.ts
//  SANCTUARY_CARE_SOUND_ON and CARE_SOUND_LEVEL, growthLook.ts SANCTUARY_GROWTH_SHOW_ON)
/** sanctuary.bodyTrimOn: 1 = each creature's still parts merged and the garden's eyes in two draws (body.ts, bodyBatch.ts: the same
 *  pixels in fewer draws, measured); 0 = one mesh per part, as before. Applies on the next visit. */
export const SANCTUARY_BODY_TRIM_ON = 1;
/** sanctuary.trainOn: 1 = the care card has a Train button (a drill by you; it trains the partner like the other care, inside the
 *  same 7 XP a day); 0 = no Train button, as before. OFF: it touches the partner's training, which is the owner's call. */
export const SANCTUARY_TRAIN_ON = 1;   // owner call 12 (2026-12-15): "Train button on"
