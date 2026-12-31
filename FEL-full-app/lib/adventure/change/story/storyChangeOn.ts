/**
 * THE STORY'S CHANGED GROUND, PUT TOGETHER (lane/world-change, knob world.changeStory). AdventureMode mounts it with one line; at 0 it is null
 * and nothing is built. One draw while a stone is up (view.ts mountStoneView); the marks ride in the magic effects' own draws (marksPen.ts).
 */
import { Color3, StandardMaterial, Vector3, type Scene } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { oneWorldOn } from '@/lib/adventure/world/oneWorld';   // lane/world-integrate
import type { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import type { StoryMap } from '@/lib/babylon/adventure/world/story/storyMap';
import { EffectsKit } from '@/lib/babylon/visual/EffectsKit';
import { drawChange } from '@/lib/babylon/visual/magicFx/worldMarks';
import { magicOneOn } from '@/lib/babylon/visual/magicFx/switches';
import { worldChangeReactOn } from '../reactOn';
import { mountMarks } from '../marksPen';
import { mountStoneView } from '../view';
import { stoneBoxes, type StoneBox } from '../wayRound';
import { mountStoryRules, type StoryRules } from './storyRules';

/** world.changeStory: 1 = your magic changes the story worlds' open ground between chapters. Ships 0: the owner decides from the films. */
export const WORLD_CHANGE_STORY = 1;
export const worldChangeStoryOn = (): boolean => (feel('world.changeStory', WORLD_CHANGE_STORY) >= 0.5 || oneWorldOn()) && magicOneOn();

export interface StoryChange extends StoryRules { stats(): { draws: number; tris: number }; /** what the camera must not look through */ camBoxes(): StoneBox[] }

export function mountStoryChange(scene: Scene, host: AdventureHost, map: StoryMap, o: { chapterRunning: () => boolean; shake?: (amp: number, ms: number) => void; say?: (line: string) => void }): StoryChange | null {
  if (!worldChangeStoryOn()) return null;
  const at = new Vector3();
  const rules = mountStoryRules(host, map, {
    chapterRunning: o.chapterRunning, react: worldChangeReactOn(),
    onEvent: (e) => { drawChange(scene, e); if (e.kind === 'raise') o.shake?.(0.07, 220); if (e.kind === 'refused') o.say?.('Not here'); },
    onCrack: (s) => { at.set(s.x, s.y + 0.6, s.z); EffectsKit.burst(scene, at, 'dust', 2.2, '#b9b2a6'); o.shake?.(0.08, 180); },
  });
  const mat = new StandardMaterial('__change_story_mat', scene); mat.diffuseColor = Color3.Gray();   // only the unused ground patch wears it
  const stones = mountStoneView(scene, rules.field, mat), marks = mountMarks(scene, rules.field, () => host.player.pos);
  const seen = scene.onBeforeRenderObservable.add(() => stones.sync(Math.min(0.05, scene.getEngine().getDeltaTime() / 1000)));
  const api: StoryChange = {
    ...rules, camBoxes: () => stoneBoxes(rules.field), stats: () => stones.stats(),
    dispose() { scene.onBeforeRenderObservable.remove(seen); marks.dispose(); stones.dispose(); mat.dispose(); rules.dispose(); },
  };
  (scene.metadata ??= {}).felStoryChange = api;   // the probe seam
  return api;
}
