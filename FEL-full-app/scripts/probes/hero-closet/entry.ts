// hero-closet: models-q's 1v1 page, plus the Closet's dressing of the finished body, so ./shots.mts can put many looks on one frozen body.
import type { AbstractMesh, Scene, TransformNode } from '@babylonjs/core';
import { dressHeroOne } from '@/lib/babylon/core/heroOneDress';
import { mountAutoLodDistance } from '@/lib/babylon/core/autoLodDistance';
import { hasLodSet } from '@/lib/babylon/core/autoLod';
import { heroOneFor } from '@/lib/babylon/core/heroOneWho';
import { identityFrom } from '@/lib/babylon/core/playerIdentity';
(window as unknown as Record<string, unknown>).__HC = {
  /** lane/builder-bar: this body in its far copy's triangles, whatever its size on screen (needs perf.autoLod 1 and the phone) */
  far: async (scene: Scene, body: { root: TransformNode; meshes: AbstractMesh[] }, url: string): Promise<string> => { const h = mountAutoLodDistance(scene, body.root, body.meshes, url, 'mobile'); if (!h) return `no far copy for ${url} (set: ${hasLodSet(url)})`; await h.force(true); return `far ${h.far}`; },
  dressHeroOne, heroOneFor, identityFrom };
import '../models-q/entry';
