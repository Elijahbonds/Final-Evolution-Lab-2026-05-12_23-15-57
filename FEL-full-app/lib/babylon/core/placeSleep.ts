/**
 * A PLACE ASLEEP (lane/world-on, world.seams). With the Coast built into the city's scene, crossing only switched the city off: nothing of it was
 * drawn, but the engine still went past every one of its meshes each frame (291 of the 561 in the scene), and the shadow cache still read where every
 * one of its casters stands. Measured in the Coast's town on the phone profile, that was most of the 1.5 ms of game code the open world added there.
 *
 * So a place you have left is put to sleep: its meshes stay in the scene, findable, with everything they hold, but the frame does not go through them.
 * Waking gives the engine back its own list, in its own order. A scene that never puts a place to sleep is untouched: nothing is mounted.
 */
import type { AbstractMesh, ISmartArrayLike, Node, Observer, Scene } from '@babylonjs/core';

export interface PlaceSleep {
  /** The places asleep from now on: the meshes under these roots are passed over ([] = none). Their owner switches the roots off, and has them awake again before they are switched on. */
  rest(roots: readonly Node[]): void;
  dispose(): void;
}

const NONE: ReadonlySet<object> = new Set();
const asleep = new WeakMap<object, ReadonlySet<object>>();
/** The meshes of this scene that are asleep now (none, unless a place in it was put to sleep). */
export const asleepIn = (scene: object): ReadonlySet<object> => asleep.get(scene) ?? NONE;

export function mountPlaceSleep(scene: Scene): PlaceSleep {
  let roots: readonly Node[] = [], stale = true;
  const list: ISmartArrayLike<AbstractMesh> = { data: [], length: 0 };
  let seen: Observer<AbstractMesh> | null = null, left: Observer<AbstractMesh> | null = null, own: Scene['getActiveMeshCandidates'] | null = null;
  const under = (m: Node): boolean => { for (let n: Node | null = m; n; n = n.parent) if (roots.includes(n)) return true; return false; };
  const sort = (): void => {
    const out = new Set<object>();
    list.data = scene.meshes.filter((m) => { if (!under(m)) return true; out.add(m); return false; });
    list.length = list.data.length;
    asleep.set(scene, out); stale = false;
  };
  const rest = (to: readonly Node[]): void => {
    if (to.length === roots.length && to.every((n, i) => n === roots[i])) return;
    roots = to;
    if (to.length) {
      if (!own) {
        const mark = (): void => { stale = true; };   // a mesh made or let go meanwhile: sorted again before the next frame looks
        seen = scene.onNewMeshAddedObservable.add(mark); left = scene.onMeshRemovedObservable.add(mark);
        own = scene.getActiveMeshCandidates;
        scene.getActiveMeshCandidates = () => { if (stale) sort(); return list; };
      }
      sort();
    } else {
      scene.onNewMeshAddedObservable.remove(seen); scene.onMeshRemovedObservable.remove(left); seen = left = null;
      scene.getActiveMeshCandidates = own!; own = null;
      asleep.delete(scene); list.data = []; list.length = 0; stale = true;
    }
  };
  return { rest, dispose: () => rest([]) };
}
