// handShapes (lane/rig-bar, 2026-12-25): the hands a body makes when no clip moves its fingers. The numbers are in ../config/handShapes.json,
// read by the offline pictures too (scripts/avatar/rig/look.py). A ball or the rim in reach comes first: handGrip.ts closes the fingers on it.
import data from '../config/handShapes.json';
import type { HandShape } from './handGrip';

export type HandShapeName = 'loose' | 'hold' | 'dribble' | 'palm' | 'release' | 'fist' | 'open' | 'raised' | 'rim' | 'point';
export const HAND_SHAPES = data.shapes as unknown as Record<HandShapeName, HandShape>;

/** A clip's name to the hand it wants while nothing is held. First match wins; anything else is a loose hand (the release after a shot is
 *  the driver's own: it needs to know which hand let the ball go). `assumption:` the lists, by the clips' names. */
const BY_CLIP: readonly [RegExp, HandShapeName][] = [
  [/point|call_ball|callout/i, 'point'],
  [/(jab|punch|^hook$|uppercut|boxing|fist|flex|victory|celebrat|chest_bump)/i, 'fist'],
  [/(guard_|_guard$|^guard$|block_stance|fight)/i, 'raised'],
  [/(defend|defense|defence|block|contest|closeout|steal|rebound|catch|receive|land|fall|crouch)/i, 'open'],
  [/(jumpshot|shot|free_throw|floater|finger_roll|follow_through|hook_shot)/i, 'loose'],
];
export function shapeForClip(clip: string): HandShapeName {
  for (const [re, s] of BY_CLIP) if (re.test(clip)) return s;
  return 'loose';
}
