/**
 * QUALITY PASS 18: the two lines AdventureMode calls, one for the test yard and one for the story. Each returns null, with
 * nothing built, while both switches are off (roam/mount.ts). With one on: the sim side is mounted on the host, the circles
 * are drawn, the view follows each frame, and everything lets go when the scene is disposed (the host's own dispose drops
 * the sim's listener), so the mode holds no state of this pass and has no teardown line for it.
 */

import type { Scene } from '@babylonjs/core';
import type { AdventureHost } from '../host/AdventureHost';
import type { SandboxSpec } from '../world/sandbox';
import type { StoryMap } from '../world/story/storyMap';
import { mountRoam, type RoamHandle, type RoamMountOptions } from './mount';
import { safeSpotsForStory, safeSpotsForYard } from './place';
import { roamChallengesOn, roamEncountersOn } from './switches';
import { buildRoamView } from './view';

export { roamKindOf } from './ids';

const phoneOf = (scene: Scene): boolean => (scene.metadata as { felTier?: string } | undefined | null)?.felTier === 'mobile';

function join(scene: Scene, host: AdventureHost, o: RoamMountOptions): RoamHandle | null {
  const roam = mountRoam(host, o);
  if (!roam) return null;
  const view = buildRoamView(scene, roam.view);
  const obs = scene.onBeforeRenderObservable.add(() => view.sync());
  scene.onDisposeObservable.addOnce(() => { scene.onBeforeRenderObservable.remove(obs); view.dispose(); roam.dispose(); });
  (scene.metadata ??= {}).felRoam = roam;   // the probe seam
  return roam;
}

/** The test yard. */
export function mountYardRoam(scene: Scene, host: AdventureHost, spec: SandboxSpec): RoamHandle | null {
  if (!roamEncountersOn() && !roamChallengesOn()) return null;
  return join(scene, host, { worldIds: [spec.id], safe: safeSpotsForYard(spec), phone: phoneOf(scene) });
}

/** The story: `chapterRunning` is the story's own answer to "is a chapter running" (roaming stands aside while it is). */
export function mountStoryRoam(scene: Scene, host: AdventureHost, map: StoryMap, chapterRunning: () => boolean): RoamHandle | null {
  if (!roamEncountersOn() && !roamChallengesOn()) return null;
  return join(scene, host, { worldIds: [...map.worlds.keys()], safe: safeSpotsForStory(map), phone: phoneOf(scene), blocked: chapterRunning });
}
