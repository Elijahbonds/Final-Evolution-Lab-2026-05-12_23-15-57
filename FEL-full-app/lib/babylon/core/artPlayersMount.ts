// ART PHASE 1's one hook into a spawn (lane/art-p1, 2026-12-04): CharacterLibrary.spawn calls mountArtPlayers once, after the identity
// pipe has dressed the body (its code-built hair and its own eye clone exist by then) and before the body merge. Each part reads its own
// knob (artPlayers.ts); every one at 0 leaves the body exactly as it was before this phase. Never throws into a spawn.

import type { AbstractMesh, Scene, Skeleton, TransformNode, Vector3 } from '@babylonjs/core';
import { isOn, readEyeLife, readFaceRig, readHairFlow, readHeroBrows } from './artPlayers';
import { mountEyeLife, type EyeLifeHandle } from '../creator/eyes/eyeLife';
import { applyHairFlow } from '../creator/hair/hairFlow';
import { hairMeshesOf } from '../creator/hair/renderHair';
import { attachBrows, wearsBrows, type BrowsHandle } from './heroBrows';
import { postureGazeOf } from '../anim/gazeTarget';
import { eyeballsOf } from '../creator/eyes/eyeLife';
import { mountFaceRig, type FaceRigHandle } from './faceRig';
import { mountFaceLife, morphSink, readFaceLife, rigSink, faceMoment, type FaceLifeHandle } from './faceLife';
import { BROW_VERTS } from './heroBrowsData';
import { onCourtMoment } from '../visual/crowd/crowdLife';
import type { Mesh } from '@babylonjs/core';

export interface ArtPlayersHandle {
  eyes: EyeLifeHandle | null;
  brows: BrowsHandle | null;
  /** lane/players-cc0: the CC0 face rig (art.faceRig) and the face's life (art.faceLife) */
  face: FaceRigHandle | null;
  life: FaceLifeHandle | null;
  /** hair materials given the flow highlight */
  hair: number;
  dispose(): void;
}

export function mountArtPlayers(scene: Scene, body: { root: TransformNode; meshes: readonly AbstractMesh[]; skeleton: Skeleton }, o: {
  tier: string;
  /** the world point the head is told to watch (SecondaryMotion's look target), or null */
  look: () => Vector3 | null;
  /** lane/players-cc0: the body's animator (its current clip is the effort / shout cue), optional */
  animator?: { readonly currentGroup: { name: string } | null } | null;
}): ArtPlayersHandle {
  let gone = false;
  let unhear: (() => void) | null = null;
  const out: ArtPlayersHandle = {
    eyes: null, brows: null, face: null, life: null, hair: 0,
    dispose() {
      gone = true; scene.onBeforeRenderObservable.remove(first); unhear?.();
      out.life?.dispose(); out.face?.dispose(); out.eyes?.dispose(); out.brows?.dispose(); out.eyes = null; out.brows = null; out.face = null; out.life = null;
    },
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
    // Quality Phase 2 face morphs r2: a LOD face-morph copy carries its own brow card; it follows art.heroBrows.
    try {
      const show = isOn(readHeroBrows());
      for (const m of body.root.getChildMeshes(false)) if (m.name.startsWith('__felBrows_lod')) m.isVisible = show;
    } catch (e) { console.warn('[FEL-ART] lod brows skipped:', e); }
    // lane/players-cc0: the face rig (its pack loads once; the parts and every new variant are made inside the load) and its life
    try { mountFace(); } catch (e) { console.warn('[FEL-ART] face skipped:', e); }
  });
  const mountFace = (): void => {
    const rigOn = isOn(readFaceRig()), lifeOn = isOn(readFaceLife());
    if (!rigOn && !lifeOn) return;
    const startLife = (sink: ReturnType<typeof rigSink> | null, deg: Readonly<Record<string, number>> | undefined): void => {
      if (!sink || !lifeOn || gone) return;
      out.life = mountFaceLife(scene, sink, {
        clip: () => o.animator?.currentGroup?.name ?? null,
        gaze: () => (out.eyes ? out.eyes.look : null),
        eyeLookDeg: deg, seed: body.skeleton.uniqueId, skeletonId: body.skeleton.uniqueId,
      });
      if (!unhear) unhear = onCourtMoment(scene, (r) => { faceMoment(scene, r.kind, r.strength); });
    };
    // a body whose own file carries the brief's shapes (the art agent's) is driven as it is; its eyes turn by their own shapes
    const own = morphSink(body.meshes);
    if (own) { if (out.eyes) out.eyes.uvGaze = false; startLife(own, undefined); return; }
    if (!rigOn) return;
    // desktop and TV: a forge rival's own brow card cannot follow the brow shapes — it gives way to the fitted brows, which can
    const cards: AbstractMesh[] = [];
    if (desk && !out.brows && wearsBrows(body.meshes)) {
      try {
        out.brows = attachBrows(scene, body.meshes, body.skeleton, { force: true });
        if (out.brows) for (const m of body.meshes) if (m.isVisible && /brow/i.test(`${m.name} ${(m.material as { albedoTexture?: { name?: string } } | null)?.albedoTexture?.name ?? ''}`) && !m.name.startsWith('__fel')) { m.isVisible = false; cards.push(m); }
      } catch (e) { console.warn('[FEL-ART] rival brows skipped:', e); }
    }
    void mountFaceRig(scene, body.meshes, {
      tier: o.tier, eyes: eyeballsOf(body.meshes), skeleton: body.skeleton,
      brows: (out.brows?.meshes ?? []) as readonly Mesh[], browRows: BROW_VERTS,
    }).then((rig) => {
      if (!rig || gone || body.root.isDisposed()) {
        rig?.dispose(); for (const c of cards) if (!c.isDisposed()) c.isVisible = true;
        if (cards.length) { out.brows?.dispose(); out.brows = null; }
        return;
      }
      out.face = rig;
      if (rig.eyeballs && out.eyes) out.eyes.uvGaze = false;   // the new eyeballs turn by the eye-look shapes
      startLife(rigSink(rig), rig.eyeLookDeg);
    }).catch((e) => console.warn('[FEL-ART] face rig skipped:', e));
  };
  return out;
}
