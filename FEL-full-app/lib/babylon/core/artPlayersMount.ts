// ART PHASE 1's one hook into a spawn (lane/art-p1, 2026-12-04): CharacterLibrary.spawn calls mountArtPlayers once, after the identity
// pipe has dressed the body (its code-built hair and its own eye clone exist by then) and before the body merge. Each part reads its own
// knob (artPlayers.ts); every one at 0 leaves the body exactly as it was before this phase. Never throws into a spawn.

import type { AbstractMesh, Scene, Skeleton, TransformNode, Vector3 } from '@babylonjs/core';
import { isOn, readEyeLife, readHairFlow, readHeroBrows } from './artPlayers';
import { mountEyeLife, type EyeLifeHandle } from '../creator/eyes/eyeLife';
import { applyHairFlow } from '../creator/hair/hairFlow';
import { hairMeshesOf } from '../creator/hair/renderHair';
import { attachBrows, type BrowsHandle } from './heroBrows';
import { postureGazeOf } from '../anim/gazeTarget';

export interface ArtPlayersHandle {
  eyes: EyeLifeHandle | null;
  brows: BrowsHandle | null;
  /** hair materials given the flow highlight */
  hair: number;
  dispose(): void;
}

export function mountArtPlayers(scene: Scene, body: { root: TransformNode; meshes: readonly AbstractMesh[]; skeleton: Skeleton }, o: {
  tier: string;
  /** the world point the head is told to watch (SecondaryMotion's look target), or null */
  look: () => Vector3 | null;
}): ArtPlayersHandle {
  let gone = false;
  const out: ArtPlayersHandle = {
    eyes: null, brows: null, hair: 0,
    dispose() { gone = true; scene.onBeforeRenderObservable.remove(first); out.eyes?.dispose(); out.brows?.dispose(); out.eyes = null; out.brows = null; },
  };
  const desk = o.tier !== 'mobile';
  // ON THE FIRST FRAME, NOT NOW: the player's identity is applied AFTER the library's spawn returns (CharacterPipeline.spawnPlayer), and
  // it builds the code-built hair and clones the eye material. Mounted inside the spawn, the hero's code-built hair was not there to be
  // given the flow, and the eye clone took its shader a frame late (the first phone sweep read +3 meshes and draws in 3v3's worst
  // sideways frame with the knobs on; docs/FEEL-PANEL.md "art-p1" has the re-measure). The first frame is still inside the load, before
  // the merge settles (BODY_MERGE_SETTLE_FRAMES), so every variant compiles at load.
  const first = scene.onBeforeRenderObservable.addOnce(() => {
    if (gone || body.root.isDisposed()) return;
    // what the head watches: SecondaryMotion's look target, else the posture layer's eyes target (the hoops modes give the head to it)
    const look = (): Vector3 | null => o.look() ?? postureGazeOf(body.skeleton);
    try { if (isOn(readEyeLife())) out.eyes = mountEyeLife(scene, body.meshes, body.skeleton, look); } catch (e) { console.warn('[FEL-ART] eyes skipped:', e); }
    try { if (desk && isOn(readHairFlow())) out.hair = applyHairFlow([...body.meshes, ...hairMeshesOf(body.root)], scene, o.tier); } catch (e) { console.warn('[FEL-ART] hair skipped:', e); }
    try { if (desk && isOn(readHeroBrows())) out.brows = attachBrows(scene, body.meshes, body.skeleton); } catch (e) { console.warn('[FEL-ART] brows skipped:', e); }
  });
  return out;
}
