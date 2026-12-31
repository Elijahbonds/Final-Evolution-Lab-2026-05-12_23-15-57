// TOUCH PANEL LINES (lane/touch-words, 2026-12-30): what the CONTROLS list says on a touch screen, for every mode whose own line names a
// pad's buttons, a stick or a key (hoops has its own file, touchHoopsLines.ts). A button is called what the deck draws on it (modeVerbs),
// the sticks are the LEFT PAD and RIGHT PAD as the rows above the lines call them, and a move the deck cannot send is left out.
// A pad and the keys keep their lists word for word, and so does the play screen's hint (staticControls). The locked modes (the Dunk
// Contest, Dunk Duel, Karate Endless, the Physics Arena) have no entry here and keep their lists on touch too.
// touchPanelLines.test.ts goes through every mode.
import { AERO_BODY_HINT, KART_BODY_HINT, SKATE_BODY_HINT } from '../modes/rideHud';

export interface TouchLines {
  lines: readonly string[];
  /** While the body plays: the mode's body words without the pad's letters. Absent = the same as before (panelLines / staticControls). */
  body?: readonly string[];
}

/** A body hint's lines but the last one, which names the pad (RB, A, B / Y) beside the touch buttons. */
const withoutPadTail = (hint: string): string[] => hint.split(' · ').filter((l) => !/ on pad \/ touch/.test(l));

export const TOUCH_LINES: Readonly<Record<string, TouchLines>> = {
  // the slingshot (L1), the clothesline (R1) and the spin (B) have no button on the deck
  football: { lines: ['Juke, hurdle — or HOLD TRUCK and run THROUGH'] },
  skateboard: {
    lines: ['LEFT PAD forward to push · POP to ollie', 'FLIP on the ground = MANUAL · GRIND the rails'],
    body: withoutPadTail(SKATE_BODY_HINT),
  },
  velocitykart: {
    lines: ['DRIFT to fill BOOST · hold BOOST to burn it', 'FIRE uses your item'],
    body: [...withoutPadTail(KART_BODY_HINT), 'FIRE uses your item'],
  },
  // the knife edge is the pad's Y
  aeroaces: {
    lines: ['STUNT: roll · pull back = loop, push = split-s'],
    body: [...withoutPadTail(AERO_BODY_HINT), 'FIRE and STUNT are on the screen'],
  },
  // hold DASH guards; the roll, the jump and Focus have no button
  karate_vs: {
    lines: [
      'hold DASH to guard, press it late to parry',
      'tap DASH to dash, double-tap power dash',
      'full power + an ELITE body: HEAVY becomes the DRAGON',
    ],
  },
  mixedcombat: {
    lines: [
      'Knock them past the glowing edge for a RING OUT',
      'side-step STRIKE and HEAVY · KICK sweeps a stepper',
      'press DASH at the last instant to parry',
      'full POWER + HEAVY = the DRAGON',
    ],
  },
  duel: { lines: ['tap BLOCK to step, double-tap to close in', 'hold BLOCK — flick TOWARD them at impact', 'for GUARD IMPACT', 'knock them OFF the edge'] },
  // the charge, the substitute and the assist have no button
  showdown: { lines: ['tap GUARD to dash · hold GUARD to guard', 'ULTIMATE: full power; until then a heavy strike'] },
  // the sprint and the grapple have no button; a trick in the air is FLIP / KICK, or OVERDRIVE's twist
  freerun: { lines: ['JUMP also vaults, rebounds and runs a wall', 'in the air: FLIP / KICK a flip · OVERDRIVE a twist', 'on the ground: FLIP / KICK a kick'] },
  bigair: { lines: ['AIR: ◀ ▶ SIDE · SPIN, SPIN again to PLANT', 'STOMP the landing'] },
  sprint: { lines: ['Alternate ◀ ▶ — tap as the ring closes.'] },
  golf: {
    lines: [
      'LEFT PAD turns the ARROW (the ring is a full swing)',
      'SWING starts it · SWING at the top for POWER',
      'SWING in the band · CLUB changes the club',
      'PAD: a springboard hop before the swing',
      'or pull the LEFT PAD back, push it STRAIGHT through',
      'drift off line hooks / slices',
    ],
  },
  // the deck prints A B C D; the arrows are its own four
  who_scene_it: {
    lines: ['pick the answer — faster is worth more', 'P1: A B C D · P2: ▲ ▶ ◀ ▼', 'first right answer takes it', 'a wrong one hands the steal over'],
  },
  // these had only their host's line ("Aim with stick · A to swing …")
  tennis: { lines: ['Aim with the LEFT PAD', 'swing as the ball arrives'] },
  tiebreak: { lines: ['Aim with the LEFT PAD', 'swing as the ball arrives'] },
  volleyball: { lines: ['Aim with the RIGHT PAD', 'HIT as the ball arrives'] },
  penalty: { lines: ['Aim with the LEFT PAD', 'STRIKE the penalty'] },
  dance: { lines: ['TAP on the beat', 'nail the count-in first', 'MATCH ON: press the button the move shows'] },
};

/** The touch list for a mode, or null: the list every device reads. */
export function touchLinesFor(modeKey: string, body = false): string[] | null {
  const t = TOUCH_LINES[modeKey];
  if (!t) return null;
  return [...(body && t.body ? t.body : t.lines)];
}

/** BODY_BOOST_LINE's touch half: the same fill words, and the deck's own BOOST instead of RB. */
export const touchBoostLine = (line: string): string => line.replace(/RB ON PAD \/ TOUCH$/, 'HOLD BOOST');
