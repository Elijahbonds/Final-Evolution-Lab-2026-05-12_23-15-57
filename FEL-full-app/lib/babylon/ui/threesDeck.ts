// THE 3V3 DECK FOLLOWS THE PLAY, AND THE PASS FAKE (lane/touch-3v3, 2026-12-30). One switch, hoops.threesDeck,
// 1 since the owner saw the pictures ("Turn them on", 2026-12-31).
//
// The phone. 1v1's buttons change with the play (touch2k.oneVOneDeckSlots); 3v3's did not, so a phone had no way to post up, plant and
// pivot, drift, sit down, box out or call the glass. Here the same four buttons change, with 1v1's words. The places are 1v1's too,
// except POST UP: 1v1 has it in the A slot, which is PASS here, so it takes the Y slot (with the ball that slot is BLOCK, which the game
// refuses). No new button, and every press is one a pad already sends (LocalInputSource reads it the same way).
//
// The pass fake, every device. A held pass is the lob (hoops.passVariantsOn), so the fake needs a press of its own: BLOCK's button with
// the ball in your hands (TRIANGLE / Y on a pad, I on the keys), which is refused there today; on touch it is a sideways swipe of PASS.
// Another button cannot be read as a tap, a double tap or a hold of PASS, so no pass waits for it and none gets slower.
import { feel } from '@/lib/feel-panel/feel';
import type { FelInput } from '../core/InputBus';
import { deckContextOn, type DeckSlot } from './touch2k';

/** hoops.threesDeck: 1 = the changing 3v3 buttons on a phone, the pass fake on every device, a drift that keeps its speed. 0 = as before. */
export const HOOPS_THREES_DECK = 1;
export const threesDeckOn = (): boolean => feel('hoops.threesDeck', HOOPS_THREES_DECK) >= 0.5;
/** The phone half also wants touch.deckContext, the switch every changing deck shares. */
export const threesTouchDeckOn = (): boolean => threesDeckOn() && deckContextOn();

export type ThreesDeck = 'ball' | 'ball-glass' | 'mate' | 'def' | 'ball-board' | 'def-board';
/** The mode's read, pure: `mine` my team's possession, `me` the ball is in my hands, `shotUp` a shot is up or off the rim, `glass` I am
 *  inside the bank band with the ball, and within THREES_GLASS_M of the rim. */
export function threesDeckFor(r: { mine: boolean; me: boolean; shotUp: boolean; glass: boolean }): ThreesDeck {
  if (r.shotUp) return r.mine ? 'ball-board' : 'def-board';
  if (!r.mine) return 'def';
  if (!r.me) return 'mate';
  return r.glass ? 'ball-glass' : 'ball';
}

/** GLASS stands in SCREEN's place only this near the rim (m). The bank band itself reaches 6.8 m, which is most of both wings: there a phone
 *  keeps SCREEN. `assumption:` inside 4.5 m a shot off the board is worth more than a call for a screen. */
export const THREES_GLASS_M = 4.5;

type Slot = 'A' | 'B' | 'X' | 'Y';
const press = (btn: 'A' | 'B' | 'X' | 'Y' | 'L1' | 'R1'): FelInput => ({ t: 'button', btn, pressed: true });
const L2: FelInput = { t: 'trigger', side: 'L', value: 1 };
/** The diamond's fixed slot colours (modeVerbs SLOT_COLOR). */
const COLOR = { A: '#22d3ee', B: '#ff6b3d', X: '#a78bfa', Y: '#ffd75e' } as const;
/** Every field written, so a merge onto modeVerbs' slot keeps nothing of it (PASS's swipe under SIT DOWN). `keep`: the slot does not
 *  change under a finger (TouchOverlay Verb). */
const slot = (k: Slot, label: string, emit: FelInput | null, o: Partial<DeckSlot> = {}): DeckSlot =>
  ({ label, emit, hold: false, latch: false, swipe: false, swipeFake: false, tag: undefined, color: emit ? COLOR[k] : '#4b5563', keep: true, rev: 0, ...o });
/**
 * The 3v3 diamond for this moment:
 *   with the ball     PASS (swipe up LOB, down BOUNCE, sideways FAKE) · SCREEN, or GLASS inside the bank band · SHOOT · POST UP
 *   a mate has it     BALL! · SHOOT; the other two empty (the game refuses a screen call and a block there)
 *   on defense        SIT DOWN · CHARGE · STEAL · BLOCK
 *   a shot is up      BOX OUT in the B slot, the A slot empty; SHOOT / STEAL and BLOCK as the possession has them
 * `rev` goes up each time the mode wants POST UP let go (a drift used it): the button switches itself off.
 */
export function threesDeckSlots(d: ThreesDeck, rev = 0): Record<Slot, DeckSlot> {
  const mine = d !== 'def' && d !== 'def-board', shotUp = d.endsWith('board');
  const X = mine ? slot('X', 'SHOOT', press('X'), { hold: true }) : slot('X', 'STEAL', press('X'), { hold: true, tag: 'HOLD UP' });
  const block = slot('Y', 'BLOCK', press('Y')), none = (k: Slot): DeckSlot => slot(k, '', null);
  if (shotUp) return { A: none('A'), B: slot('B', 'BOX OUT', press('L1'), { hold: true }), X, Y: mine ? none('Y') : block };
  if (!mine) return { A: slot('A', 'SIT DOWN', L2, { latch: true }), B: slot('B', 'CHARGE', press('B'), { hold: true }), X, Y: block };
  if (d === 'mate') return { A: slot('A', 'BALL!', press('A'), { color: '#fbbf24' }), B: none('B'), X, Y: none('Y') };
  return {
    A: slot('A', 'PASS', press('A'), { swipe: true, swipeFake: true, tag: '↔ FAKE' }),
    B: d === 'ball-glass' ? slot('B', 'GLASS', press('R1'), { latch: true }) : slot('B', 'SCREEN', press('B')),
    X, Y: slot('Y', 'POST UP', L2, { latch: true, rev }),
  };
}

const DECKS: ReadonlySet<string> = new Set<ThreesDeck>(['ball', 'ball-glass', 'mate', 'def', 'ball-board', 'def-board']);
/** What the 3v3 host adds to TouchOverlay: the deck's `overrides`, or nothing when off or before the mode has named a deck (the host then
 *  keeps its one change: PASS reads BALL! off the ball). */
export function threesDeckProps(hud: { deck?: unknown; deckRev?: unknown }): { overrides?: Record<Slot, DeckSlot> } {
  if (threesTouchDeckOn() && typeof hud.deck === 'string' && DECKS.has(hud.deck)) return { overrides: threesDeckSlots(hud.deck as ThreesDeck, Number(hud.deckRev) || 0) };
  return {};
}

/**
 * The plant after a drift. L2 with a hard cut on a sprint is the momentum drift, which keeps the speed; but L2 is also PLANT YOUR FOOT,
 * which zeroes it on the same frame for as long as L2 is down. With the switch on, the L2 press that made a drift stays that drift's until
 * it is let go; the next press plants. Returns whether the plant may read L2 now.
 */
export class DriftPress {
  private spent = false;
  drifted(): void { this.spent = true; }
  mayPlant(brace: boolean, on: boolean): boolean { if (!brace || !on) this.spent = false; return !this.spent; }
}
