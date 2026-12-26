/**
 * THE SCULPTED BODIES AND THE CORNER-DARKENING (lane/monster-bar; only with art.monsterOne). On a computer a pass darkens every hollow of the
 * finished picture (scene/QualityTier.ts mountSsao). A sculpted body has its hollows baked in, so it was darkened twice, and the light in its
 * eyes and the ball was turned down with them: measured, that pass alone was the difference from a phone, which has none. The pass reads
 * depth from the geometry buffer; these bodies are left out of that buffer. One draw fewer on a computer, nothing on a phone.
 */
import type { AbstractMesh, Scene, SmartArray, SubMesh } from '@babylonjs/core';

type Draw = (opaque: SmartArray<SubMesh>, alphaTest: SmartArray<SubMesh>, transparent: SmartArray<SubMesh>, depthOnly: SmartArray<SubMesh>, before?: () => void) => void;
interface Target { customRenderFunction: Draw }

/** `skip` true = not in the buffer the pass reads. `sync` once a frame (the buffer may be made after this is); `dispose` puts it back. */
export function keepOutOfCornerDark(scene: Scene, skip: (m: AbstractMesh) => boolean): { sync(): void; dispose(): void } {
  let on: Target | null = null, was: Draw | null = null, mine: Draw | null = null;
  const kept = [0, 1, 2, 3].map(() => ({ data: [] as SubMesh[], length: 0 }));
  const sift = (list: SmartArray<SubMesh>, i: number) => { const k = kept[i]; k.length = 0; for (let j = 0; j < list.length; j++) if (!skip(list.data[j].getMesh())) k.data[k.length++] = list.data[j]; k.data.length = k.length; return k as unknown as SmartArray<SubMesh>; };
  const back = () => { if (on && was && on.customRenderFunction === mine) on.customRenderFunction = was; on = null; was = null; mine = null; };
  return {
    sync() {
      const t = ((scene as unknown as { geometryBufferRenderer?: { getGBuffer(): unknown } | null }).geometryBufferRenderer?.getGBuffer() ?? null) as Target | null;
      if (t === on) return;
      back(); if (!t?.customRenderFunction) return;
      on = t; const own = was = t.customRenderFunction; mine = (o, a, tr, d, b) => own(sift(o, 0), sift(a, 1), sift(tr, 2), sift(d, 3), b); t.customRenderFunction = mine;
    },
    dispose: back,
  };
}
