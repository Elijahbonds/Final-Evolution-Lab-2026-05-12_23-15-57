// superCut (lane/fight-b, 2026-12-23): a super's camera in a world that is not a flat ring.
//
// The fights' cut is written for a ring at height 0 with nothing round it. In the adventure family the fighters stand on ramps and roofs
// between walls: the cut looked at the ground under them, or out of a wall. There the director is given the floor under the player, which
// lifts the whole cut, and a sightline test, which picks the side of the fight the camera can see from. With neither side clear the play
// camera stays (the grade, the lines, the bars and the hit-stop still play). A mode that gives neither gets the cut exactly as before.
import { Ray, Vector3, type AbstractMesh, type Scene } from '@babylonjs/core';
import { DRAGON_CUT, dragonCutAt, type Ground, type LivePose } from './fightShots';

type P3 = { x: number; y: number; z: number };
export type Sees = (from: P3, to: P3) => boolean;
const up = (p: P3, y: number): P3 => ({ x: p.x, y: p.y + y, z: p.z });
/** Pure: a pose lifted by `y` metres. */
export function lift<T extends { pos: P3; target: P3 }>(s: T, y: number): T { return y === 0 ? s : { ...s, pos: up(s.pos, y), target: up(s.target, y) }; }

/** Pure: which side of the fight (+1 / -1) the cut can be shot from, the asked one first; 0 = neither. Looks at the wind-up's first and last
 *  places and at the blow's. */
export function clearSide(side: number, windupSec: number, impactOnly: boolean, atk: Ground, def: Ground, y: number, sees: Sees): number {
  const wind = impactOnly ? 0 : Math.max(DRAGON_CUT.minWindupSec, windupSec), live: LivePose = { pos: { x: 0, y: 0, z: 0 }, target: { x: 0, y: 0, z: 0 }, fov: 0.8 };
  for (const s of [side, -side]) {
    const at = (impactOnly ? [0.01] : [0.01, wind - 0.01, wind + 0.01]).map((t) => dragonCutAt(t, { atk, def, side: s, windupSec, impactOnly }, live).shot);
    if (at.every((p) => p === 'play' || sees(up(p.pos, y), up(p.target, y)))) return s;
  }
  return 0;
}

/** Nothing solid of the world between two points: walls, ramps and the sky's own shell count; people, effects and see-through things do not. */
export function worldSees(scene: Scene): Sees {
  const solid = (m: AbstractMesh): boolean => m.isEnabled() && m.isVisible && m.layerMask !== 0 && m.visibility >= 1 && !m.skeleton && !m.infiniteDistance
    && (m.material?.alpha ?? 0) >= 1 && !/^(br_imp_|br_loot|player_|fel_discs|fx_|__felBody)|_(weapon|bar)$/.test(m.name);
  return (from, to) => {
    const a = new Vector3(from.x, from.y, from.z), d = new Vector3(to.x, to.y, to.z).subtractInPlace(a), len = d.length();
    if (len < 0.01) return true;
    // looked at from the fighter outward: the lens may stand just inside a wall whose inner face is not drawn
    const back = new Ray(new Vector3(to.x, to.y, to.z), d.scale(-1 / len), len);
    return !scene.pickWithRay(back, solid, true)?.hit && !scene.pickWithRay(new Ray(a, d.scale(1 / len), len), solid, true)?.hit;
  };
}
