/**
 * THE FIRST DRAW, SPREAD OUT (lane/world-integrate, world.one). A shader that is compiled is still not free: the graphics driver finishes the work the
 * first time something is drawn with it, and a new place, a townsperson or a market stall brings a dozen such firsts into one picture. Measured on the
 * test drive: pictures of 0.5 to 0.9 s in which the game's own code took 9 to 28 ms.
 *
 * So whatever is about to be seen is drawn once beforehand, ONE NEW LOOK A FRAME, into the same picture, clipped to a single pixel of its corner: the
 * driver does its work, nobody sees it. A look is a material with its shader; one already drawn (here, or in play) is never drawn again. A mesh whose
 * shader is not compiled yet is asked for and waits its turn, and one that never becomes ready is passed over.
 */
import type { AbstractMesh, Node, Observer, Scene, SubMesh } from '@babylonjs/core';

/** A mesh whose shader is still compiling is asked this many frames running, then passed over. */
export const FIRST_DRAW_WAIT_FRAMES = 180;
/** Meshes looked at in one frame while searching for the next new look (most are known already). */
export const FIRST_DRAW_LOOK_AT = 24;

type Drawn = AbstractMesh & { render?(s: SubMesh, alpha: boolean): unknown; getInstancedMesh?: unknown; sourceMesh?: unknown; thinInstanceCount?: number };
interface Job { left: Drawn[]; waited: number; done: () => void }

const lookOf = (s: SubMesh): string | null => { const e = s.effect, m = s.getMaterial(); return e && m ? `${m.uniqueId}:${e.uniqueId}` : null; };

export class FirstDraws {
  private readonly jobs: Job[] = [];
  private readonly seen = new WeakSet<object>();
  private readonly looks = new Set<string>();
  private readonly obs: Observer<Scene> | null;
  /** How many looks were drawn ahead, how many were passed over (tests, the test drive). */
  ahead = 0; passed = 0;

  constructor(private readonly scene: Scene) { this.obs = scene.onAfterDrawPhaseObservable.add(() => this.step()); }

  /** Draw these ahead, whether or not they are switched on yet; `done` once all have been (at once if none is new). */
  add(meshes: readonly AbstractMesh[]): Promise<void> {
    return new Promise((done) => {
      const left = (meshes as readonly Drawn[]).filter((m) => typeof m.render === 'function' && !m.sourceMesh && !!m.subMeshes?.length && !this.seen.has(m));
      if (!left.length || this.scene.isDisposed) { done(); return; }
      this.jobs.push({ left, waited: 0, done });
    });
  }
  get busy(): boolean { return this.jobs.length > 0; }

  private know(m: Drawn): void { this.seen.add(m); for (const s of m.subMeshes ?? []) { const k = lookOf(s); if (k) this.looks.add(k); } }

  private step(): void {
    const act = this.scene.getActiveMeshes();
    for (let i = 0; i < act.length; i++) { const m = act.data[i] as Drawn; if (!this.seen.has(m)) this.know(m); }
    const j = this.jobs[0];
    if (!j) return;
    for (let k = 0; k < FIRST_DRAW_LOOK_AT && j.left.length; k++) {
      const m = j.left[0];
      if (m.isDisposed() || this.seen.has(m) || !m.isVisible || !m.material) { j.left.shift(); continue; }
      let ready = false;
      try { ready = m.isReady(true); } catch { j.waited = FIRST_DRAW_WAIT_FRAMES; }
      if (!ready) {
        if (++j.waited >= FIRST_DRAW_WAIT_FRAMES) { j.left.shift(); j.waited = 0; this.passed++; } else j.left.push(j.left.shift()!);   // the others meanwhile
        return;
      }
      j.waited = 0;
      if (this.draw(m)) return;   // it stays first in line: a joined body is one mesh with a look for every part of it
      j.left.shift(); this.seen.add(m);
    }
    if (!j.left.length) { this.jobs.shift(); j.done(); }
  }

  /** True when something new went to the driver. */
  private draw(m: Drawn): boolean {
    const s = m.subMeshes!.find((q) => { const k = lookOf(q); return !!k && !this.looks.has(k); });
    if (!s) return false;
    this.looks.add(lookOf(s)!);
    const engine = this.scene.getEngine(), off: Node[] = [];
    for (let n: Node | null = m; n; n = n.parent) if (!n.isEnabled(false)) off.push(n);
    for (const n of off) n.setEnabled(true);
    engine.enableScissor(0, 0, 1, 1);
    try {
      m.computeWorldMatrix(true); m.skeleton?.prepare();
      m.render!(s, !!s.getMaterial()?.needAlphaBlendingForMesh(m));
      this.ahead++;
    } catch (e) { this.passed++; console.warn('[FIRST-DRAW]', m.name, (e as Error)?.message ?? e); } finally {
      engine.disableScissor(); engine.setAlphaMode(0);
      for (const n of off) n.setEnabled(false);
    }
    return true;
  }

  dispose(): void { if (this.obs) this.scene.onAfterDrawPhaseObservable.remove(this.obs); for (const j of this.jobs.splice(0)) j.done(); }
}

const own = new WeakMap<Scene, FirstDraws>();
/** The scene's one list (the looks already drawn are the scene's, whichever place asks). Goes with the scene. */
export function firstDrawsOf(scene: Scene): FirstDraws {
  let f = own.get(scene);
  if (!f) { f = new FirstDraws(scene); own.set(scene, f); scene.onDisposeObservable.addOnce(() => { own.get(scene)?.dispose(); own.delete(scene); }); }
  return f;
}
