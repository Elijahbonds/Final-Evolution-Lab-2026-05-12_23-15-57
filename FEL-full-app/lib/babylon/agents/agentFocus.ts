/**
 * lib/babylon/agents/agentFocus.ts — picking a body out of the yard, and where to stand to look at it. Pure: no
 * Babylon import, no scene, no camera. Everything here is arithmetic and a walk up a parent chain.
 *
 * Clicking a body is the obvious way to ask "what is THIS one doing", and until now there was no way to ask it: the
 * only way to read a station was to fly the camera until its plate was big enough. The scene work (the pointer
 * observable, moving the camera) stays in AgentYard.ts; the two things worth getting right are here, where they can
 * be measured.
 *
 * Owner, 2026-12-29: new features ship switched OFF. Nothing here installs anything — the caller only reaches this
 * module when AGENT_YARD_INTERACT_ENABLED is on — and with the flag off no pointer handler exists at all.
 */

/** How far in front of a body the camera stands, in metres. [TUNE] */
export const FOCUS_DISTANCE_M = 4.6;
/** How high the camera floats above the body's feet, in metres. [TUNE] */
export const FOCUS_EYE_M = 2.0;
/** How high it looks — between the chest and the nameplate, so both are in frame. [TUNE] */
export const FOCUS_LOOK_M = 1.45;
/** How far up a parent chain a pick may climb before we call it a loop and give up. */
export const MAX_CLIMB = 24;

/** The least a node must have for the climb: its parent, or null at the top. Babylon's Node satisfies this. */
export interface Parented {
  readonly parent?: Parented | null;
}

export interface FocusView {
  readonly from: readonly [number, number, number];
  readonly at: readonly [number, number, number];
}

/**
 * Whose body did the pointer hit? A pick lands on whatever MESH is under it — a baked body, its desk, its nameplate
 * — never on the root that identifies the agent, so the answer is found by climbing to the first node that something
 * owns. The climb is bounded: a malformed parent chain is a wrong answer, not a hung tab.
 *
 * Matching on the node rather than on its NAME is deliberate. Names here are derived from an agent's id through a
 * lossy transform (`pm-2` and `pm_2` both become `pm_2`), so a name match would be a guess that usually works.
 */
export function agentOfPick<T>(hit: Parented | null | undefined, owners: ReadonlyMap<unknown, T>): T | null {
  let node: Parented | null | undefined = hit;
  for (let step = 0; step < MAX_CLIMB && node; step += 1) {
    const owner = owners.get(node);
    if (owner !== undefined) return owner;
    node = node.parent;
  }
  return null;
}

/**
 * Where to put a camera to look one body in the face.
 *
 * A body faces its own local +Z — that is where its desk is — so the camera stands that way and looks back, which
 * puts the desk between you and it the way a visitor would stand. It frames the nameplate too: the plate sits at
 * 2.22 m and the feet at 0, so the look height sits between them rather than on the body's middle.
 */
export function focusViewOf(
  at: readonly [number, number, number],
  yaw: number,
  o: { distance?: number; eye?: number; look?: number } = {},
): FocusView {
  const d = o.distance ?? FOCUS_DISTANCE_M;
  const eye = o.eye ?? FOCUS_EYE_M;
  const look = o.look ?? FOCUS_LOOK_M;
  const [x, y, z] = at;
  return {
    from: [x + Math.sin(yaw) * d, y + eye, z + Math.cos(yaw) * d],
    at: [x, y + look, z],
  };
}
