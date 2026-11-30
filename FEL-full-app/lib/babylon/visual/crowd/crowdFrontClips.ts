// crowdFrontClips — CROWD-FORGE-IDLE-1 v4: the front-row forge rivals (halo, quill, sol, yara) stop T-posing in a cheer.
//
// The crowd's own clips (crowdClips.ts) are arm-less: the Meshy fans' arms ride the torso, so a forge rival baked with them keeps
// the T-pose arms of its bind. 3D Art's per-body v4 cheer is a clip-only GLB per rival (22 bones, absolute local TRS tracks, a
// 4.0 s loop at 30 fps, first key == last) authored for that rival's own rig. Under the setting CROWD_FORGE_FRONT_ENABLED (the
// existing forge-front flag, crowdFront.forgeFrontOn) the bake replaces that body's `stand_cheer` range with the v4 loop. Off, none
// of this runs: no file is requested and every range is the shared one, byte for byte.
//
// SOURCE OF TRUTH: /workspace/fel-specs/crowd-forge-idle-2026-11-10/ (NOTES.md, SHA1SUMS.txt). ONLY the four `-v4` clip files
// are used; v1–v3 cheers and every master/skinned file stay out. There is NO v4 idle for any body (and no idle at all for sol and
// yara), so IDLE is empty on purpose: the standing and seated idles stay the shared arm-less ones until 3D Art delivers a v4 idle.
//
// The pure parts (the manifest, the layout, the durations) have no Babylon import beyond the types; the loader and the sampler
// need a scene and are exercised on a real rival in crowdFrontClips.test.ts.

import { LoadAssetContainerAsync } from '@babylonjs/core';
import type { AssetContainer, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { boneNode } from '../../anim/boneLookup';
import { CROWD_FRONT_KEYS } from './crowdFront';
import { CROWD_CLIPS, layoutClips, type ClipRange, type CrowdClipName, type CrowdClipSpec } from './crowdVat';

export const FRONT_V4_DIR = '/models/crowd-forge-v4';
/** The clip the v4 files carry (the glTF animation's name). */
export const FRONT_CHEER_CLIP_NAME = 'crowd_cheer';
/** A v4 loop: 4.0 s, 121 keys at 30 fps, the last key equal to the first (120 content rows). */
export const FRONT_CHEER_SECONDS = 4;
/** The VAT clip the v4 cheer replaces on a front body. */
export const FRONT_CHEER_SLOT: CrowdClipName = 'stand_cheer';

export interface FrontClipFile {
  key: string;
  /** The URL the app loads it from (public/ + this). */
  url: string;
  /** Size and sha1 pinned by SHA1SUMS.txt in the spec folder (clips/<key>.crowd_cheer-v4.glb). */
  bytes: number;
  sha1: string;
}

/** Each front-row body's OWN v4 cheer, in CROWD_FRONT_KEYS order. */
export const FRONT_CHEER_FILES: readonly FrontClipFile[] = [
  { key: 'halo', url: `${FRONT_V4_DIR}/halo.crowd_cheer-v4.glb`, bytes: 127504, sha1: 'b2b7cc2681aafed6123d4737d0f1286df2c60e15' },
  { key: 'quill', url: `${FRONT_V4_DIR}/quill.crowd_cheer-v4.glb`, bytes: 127456, sha1: '9b2c8df72d720f0bcc2fb64f2624a064028f0a10' },
  { key: 'sol', url: `${FRONT_V4_DIR}/sol.crowd_cheer-v4.glb`, bytes: 127376, sha1: '5b8a738d0d4d39218dc5c2eda531e6b802e24c0d' },
  { key: 'yara', url: `${FRONT_V4_DIR}/yara.crowd_cheer-v4.glb`, bytes: 127444, sha1: '93bb4476174591c09433055877114ddac0dd8899' },
];

/** No v4 idle exists for any body (spec folder, 2026-11-10): a body with an entry here would bake it into its `stand_idle`.
 *  Left empty on purpose; see the header. */
export const FRONT_IDLE_FILES: readonly FrontClipFile[] = [];

/** A front-row body's v4 cheer URL, by its key (undefined: none delivered for that body, it keeps the shared clips). */
export function frontCheerUrl(key: string): string | undefined {
  return FRONT_CHEER_FILES.find((f) => f.key === key)?.url;
}
/** The v4 cheer URL for each of CROWD_FRONT_KEYS, in order (the order the front bodies bake in). */
export const FRONT_CHEER_URLS: readonly (string | undefined)[] = CROWD_FRONT_KEYS.map(frontCheerUrl);

/** The shared clip list with `stand_cheer` as one v4 loop. */
export function frontClipSpecs(): readonly CrowdClipSpec[] {
  return CROWD_CLIPS.map((c) => (c.name === FRONT_CHEER_SLOT ? { ...c, seconds: FRONT_CHEER_SECONDS } : c));
}
let layout: { ranges: Record<CrowdClipName, ClipRange>; rows: number } | null = null;
/** The ranges of a front body baked with its v4 cheer (every body's layout is the same: the loops are one length). */
export function frontLayout(): { ranges: Record<CrowdClipName, ClipRange>; rows: number } {
  return (layout ??= layoutClips(frontClipSpecs()));
}

/** How long a front fan's cheer step plays: whole v4 loops (at least one), so it ends where the loop does. Other clips: as planned. */
export function frontStepSeconds(clip: CrowdClipName, planned: number): number {
  if (clip !== FRONT_CHEER_SLOT || !Number.isFinite(planned)) return planned;
  return Math.max(1, Math.round(planned / FRONT_CHEER_SECONDS)) * FRONT_CHEER_SECONDS;
}

/** A loaded v4 cheer, ready to be sampled onto a rival's live skeleton. */
export interface FrontCheer {
  container: AssetContainer;
  /** Pose `sk` as the v4 loop is at `t` seconds (wraps at the loop length). */
  pose(t: number): void;
  dispose(): void;
}

/** Load one v4 cheer and bind its tracks to `sk`'s bones by name (the prefix-tolerant lookup). Throws if the clip is missing. */
export async function loadFrontCheer(scene: Scene, url: string, sk: Skeleton, pluginExtension?: string): Promise<FrontCheer> {
  const container = await LoadAssetContainerAsync(url, scene, pluginExtension ? { pluginExtension } : undefined);
  const group = container.animationGroups.find((g) => g.name === FRONT_CHEER_CLIP_NAME) ?? container.animationGroups[0];
  if (!group) { container.dispose(); throw new Error(`no animation in ${url}`); }
  const tracks: { node: TransformNode; ta: (typeof group.targetedAnimations)[number] }[] = [];
  for (const ta of group.targetedAnimations) {
    const name = (ta.target as { name?: string }).name;
    const node = name ? boneNode(sk, name) : null;
    if (node) tracks.push({ node, ta });
  }
  if (!tracks.length) { container.dispose(); throw new Error(`no bone of the rig matches ${url}`); }
  return {
    container,
    pose(t: number): void {
      const loopT = t - Math.floor(t / FRONT_CHEER_SECONDS) * FRONT_CHEER_SECONDS;
      for (const { node, ta } of tracks) {
        const a = ta.animation;
        const v = a.evaluate(loopT * a.framePerSecond) as { clone?: () => unknown } | number;
        (node as unknown as Record<string, unknown>)[a.targetProperty] = typeof v === 'object' && v?.clone ? v.clone() : v;
      }
    },
    dispose(): void { container.dispose(); },
  };
}
