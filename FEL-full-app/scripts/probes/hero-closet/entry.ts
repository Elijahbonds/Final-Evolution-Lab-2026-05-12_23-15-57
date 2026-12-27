// hero-closet: models-q's 1v1 page, plus the Closet's dressing of the finished body, so ./shots.mts can put many looks on one frozen body.
import type { AbstractMesh, Scene, TransformNode } from '@babylonjs/core';
import { dressHeroOne } from '@/lib/babylon/core/heroOneDress';
import { mountAutoLodDistance } from '@/lib/babylon/core/autoLodDistance';
import { hasLodSet } from '@/lib/babylon/core/autoLod';
import { heroOneFor } from '@/lib/babylon/core/heroOneWho';
import { identityFrom } from '@/lib/babylon/core/playerIdentity';
import { hairSwingRigOf } from '@/lib/babylon/creator/hair/renderHair';
import { applyHairFlow } from '@/lib/babylon/creator/hair/hairFlow';
import { stepSwing } from '@/lib/babylon/creator/parts/swing';
(window as unknown as Record<string, unknown>).__HC = {
  /** lane/builder-bar: this body in its far copy's triangles, whatever its size on screen (needs perf.autoLod 1 and the phone) */
  far: async (scene: Scene, body: { root: TransformNode; meshes: AbstractMesh[] }, url: string): Promise<string> => { const h = mountAutoLodDistance(scene, body.root, body.meshes, url, 'mobile'); if (!h) return `no far copy for ${url} (set: ${hasLodSet(url)})`; await h.force(true); return `far ${h.far}`; },
  /** lane/builder-bar: the frozen page's clock stands, so the hair is given its time by hand */
  swing: (root: TransformNode, n: number): number => { const r = hairSwingRigOf(root); if (r) for (let i = 0; i < n; i++) stepSwing(r, 1 / 60); return r ? r.chains.length : 0; },
  /** what art.hairFlow did to the library's hair before it was kept off it */
  flow: (body: { root: TransformNode }, scene: Scene): number => { const M = body.root.getChildMeshes(false).filter((m) => m.material?.name === 'felHairFine'); for (const m of M) m.material!.metadata = { felHair: true }; return applyHairFlow(M, scene, 'desktop'); },
  dressHeroOne, heroOneFor, identityFrom };
import '../models-q/entry';
