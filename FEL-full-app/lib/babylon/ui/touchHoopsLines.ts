// TOUCH HOOPS LINES (lane/pause-glass, 2026-12-30): the 1v1 and 3v3 OFFENSE / DEFENSE lists in the words of the touch deck. The lists
// themselves (onevoneRules / threevthreeControls) name a pad's buttons and keys (R2, SQUARE, SHIFT + L), which a phone does not have.
// Here every button is called what the deck draws on it (TouchOverlay, touch2k.oneVOneDeckSlots, modeVerbs), every press is one the deck
// really sends, and a move with no button on touch is left out:
//   3v3  POST UP, SIT DOWN, BOX OUT, GLASS and the pass fake are the changing deck's (hoops.threesDeck); at 0 none has a button: left out.
//   1v1  POST UP, SIT DOWN and BOX OUT are the context deck's (touch.deckContext); without it they are left out here too.
// touchHoopsLines.test.ts holds the words to the deck. A pad and the keys keep their own lists, word for word.
import { deckContextOn, passSwipeOn, sprintRingOn } from './touch2k';
import { threesTouchDeckOn } from './threesDeck';

const sprintLine = (): string => (sprintRingOn() ? 'SPRINT: push the LEFT PAD past its edge' : 'SPRINT: hold TURBO + a direction');

export function onevoneTouchOffense(): string {
  return [
    sprintLine(),
    'SHOOT: hold it, let go in the green',
    'AT THE RIM: sprint + SHOOT = DUNK, SHOOT alone = LAY IT IN',
    'DRIBBLE MOVES on the RIGHT PAD (relative to the ball hand): flick TOWARD the ball = hesi, AWAY = between the legs, UP-AWAY = crossover, UP = in and out',
    'DOWN-AWAY = behind the back, DOWN = STEP-BACK (shoot inside it = the step-back jumper), UP-TOWARD = size-ups, ROTATE = SPIN, hold it out = PAUSIN',
    'ESCAPES: sprint with any of them (crossover → momentum cross · down → the SNATCHBACK · rotate → the WRAP SPIN)',
    ...(deckContextOn() ? ['POST UP: tap it near the block, tap again to stop (back to the rim: SHOOT = HOOK · LEFT PAD off the rim + SHOOT = FADE, with a sprint = SHIMMY FADE · LEFT PAD at the rim + SHOOT = DROP STEP · swing the LEFT PAD across = SPIN · let go early = PUMP FAKE, then SHOOT again = UP AND UNDER)'] : []),
    'drive into a body to SPIN off him',
  ].join(' · ');
}

export function onevoneTouchDefense(): string {
  const ctx = deckContextOn();
  return [
    'STAY IN FRONT — they sidestep, you slide',
    ...(ctx ? ['SIT DOWN: tap it to slide faster, tap again to stand'] : []),
    `${ctx ? 'STEAL' : 'SHOOT'}: ${ctx ? 'tap it' : 'tap it to STEAL'} as the ball crosses over (hold it for a HAND UP)`,
    'BLOCK: jump on the gather',
    'CHARGE: hold it to plant and TAKE THE CHARGE',
    ...(ctx ? ['BOX OUT: hold it when a shot comes off the rim'] : []),
  ].join(' · ');
}

export function threevthreeTouchOffense(): string {
  const ctx = threesTouchDeckOn();
  return [
    sprintLine(),
    'AT THE RIM: sprint + SHOOT = DUNK, SHOOT alone = LAY IT IN',
    'SHOOT: hold it, let go in the green',
    `PASS: lean the LEFT PAD at a teammate and tap${passSwipeOn() ? ` (swipe up = LOB, swipe down = BOUNCE${ctx ? ', swipe sideways = FAKE' : ''})` : ''}`,
    'BALL!: off the ball, tap it to CALL FOR IT',
    'SCREEN: tap it to call one',
    ...(ctx ? [
      'GLASS: in range of the board it takes SCREEN\'s place. Tap it before you shoot to bank it',
      'POST UP: tap it near the block, tap again to stop (SHOOT = HOOK · LEFT PAD off the rim + SHOOT = FADE, with a sprint = SHIMMY FADE · LEFT PAD at the rim + SHOOT = DROP STEP · swing the LEFT PAD across = SPIN · let go early = PUMP FAKE, then SHOOT again = UP AND UNDER)',
      'POST UP away from the block plants your foot: swing the LEFT PAD to PIVOT',
      'POST UP in the middle of a hard cut at a sprint = DRIFT, no speed lost',
    ] : []),
    'RIGHT PAD: the dribble moves',
    'snap the LEFT PAD to break ankles',
  ].join(' · ');
}

export function threevthreeTouchDefense(): string {
  const ctx = threesTouchDeckOn();
  return [
    'STAY IN FRONT of the ball (the pink ring)',
    ...(ctx ? ['SIT DOWN: tap it to slide faster, tap again to stand'] : []),
    ctx ? 'STEAL: tap it to poke the ball (hold it for a HAND UP)' : 'SHOOT: tap it to POKE (hold it for a HAND UP)',
    'BLOCK: jump on the gather',
    `${ctx ? 'CHARGE' : 'SCREEN'}: hold it to plant and TAKE THE CHARGE`,
    ...(ctx ? ['BOX OUT: hold it while a shot is up'] : []),
  ].join(' · ');
}
